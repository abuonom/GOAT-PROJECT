import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { DISABLED_BAN_DURATION, isBanned } from '@/lib/league/replacement'

async function requireAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  return profile?.role === 'admin' ? user : null
}

export async function GET() {
  const admin = await requireAdmin()
  if (!admin) return NextResponse.json({ error: 'Accesso negato' }, { status: 403 })

  const adminClient = createAdminClient()
  const { data: { users }, error } = await adminClient.auth.admin.listUsers({ perPage: 1000 })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Fetch all profiles to enrich with role
  const { data: profiles } = await adminClient
    .from('profiles')
    .select('id, display_name, role')

  const profileMap = Object.fromEntries(
    (profiles ?? []).map((p: { id: string; display_name: string | null; role: string }) => [p.id, p])
  )

  // Fetch franchise assignments for current active season
  const { data: activeSeason } = await adminClient
    .from('seasons')
    .select('id')
    .eq('status', 'active')
    .single()

  const franchiseMap: Record<string, { franchiseName: string | null; franchiseAbbr: string | null }> = {}
  if (activeSeason) {
    const { data: members } = await adminClient
      .from('league_members')
      .select('user_id, franchises(name, abbreviation)')
      .eq('season_id', activeSeason.id)

    for (const m of (members ?? [])) {
      const f = m.franchises as unknown as { name: string; abbreviation: string } | null
      franchiseMap[m.user_id] = { franchiseName: f?.name ?? null, franchiseAbbr: f?.abbreviation ?? null }
    }
  }

  // Utenti con storico (franchigia in qualunque stagione, crediti, acquisti): non eliminabili
  const historyIds = new Set<string>()
  for (const table of ['league_members', 'gm_credit_ledger', 'gm_shop_transactions'] as const) {
    const { data: rows } = await adminClient.from(table).select('user_id')
    for (const r of (rows ?? []) as Array<{ user_id: string }>) historyIds.add(r.user_id)
  }

  const enriched = (users as Array<{ id: string; email?: string; created_at: string; last_sign_in_at?: string | null; email_confirmed_at?: string | null; banned_until?: string | null }>).map(u => ({
    id: u.id,
    email: u.email,
    created_at: u.created_at,
    last_sign_in_at: u.last_sign_in_at,
    email_confirmed_at: u.email_confirmed_at,
    display_name: profileMap[u.id]?.display_name ?? null,
    role: profileMap[u.id]?.role ?? 'gm',
    franchiseName: franchiseMap[u.id]?.franchiseName ?? null,
    franchiseAbbr: franchiseMap[u.id]?.franchiseAbbr ?? null,
    disabled: isBanned(u.banned_until),
    hasHistory: historyIds.has(u.id),
  }))

  return NextResponse.json({ users: enriched })
}

export async function DELETE(request: Request) {
  const admin = await requireAdmin()
  if (!admin) return NextResponse.json({ error: 'Accesso negato' }, { status: 403 })

  const { userId } = await request.json()
  if (!userId) return NextResponse.json({ error: 'userId richiesto' }, { status: 400 })
  if (userId === admin.id) return NextResponse.json({ error: 'Non puoi eliminare il tuo account' }, { status: 400 })

  const adminClient = createAdminClient()

  // Un account con storico (squadra, crediti, acquisti) non si elimina: si disattiva.
  for (const table of ['league_members', 'gm_credit_ledger', 'gm_shop_transactions', 'gm_shop_upgrades', 'goat_draft_participants'] as const) {
    const { count, error: countError } = await adminClient
      .from(table).select('user_id', { count: 'exact', head: true }).eq('user_id', userId)
    if (countError) return NextResponse.json({ error: countError.message }, { status: 500 })
    if ((count ?? 0) > 0) {
      return NextResponse.json({
        error: 'Questo account ha uno storico (squadra, crediti o acquisti) e non si può eliminare. Usa "Disattiva": non potrà più accedere ma lo storico resta.',
      }, { status: 409 })
    }
  }

  const { error } = await adminClient.auth.admin.deleteUser(userId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ success: true })
}

// PATCH: update user role or reset password
export async function PATCH(request: Request) {
  const admin = await requireAdmin()
  if (!admin) return NextResponse.json({ error: 'Accesso negato' }, { status: 403 })

  const body = await request.json()
  const { userId, action } = body

  if (!userId) return NextResponse.json({ error: 'userId richiesto' }, { status: 400 })

  const adminClient = createAdminClient()

  // Reset password
  if (action === 'reset_password') {
    const { password } = body
    if (!password || password.length < 6) return NextResponse.json({ error: 'Password di almeno 6 caratteri' }, { status: 400 })
    const { error } = await adminClient.auth.admin.updateUserById(userId, { password })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  // Disattiva / riattiva l'account (non cancella nulla)
  if (action === 'disable' || action === 'enable') {
    if (userId === admin.id) return NextResponse.json({ error: 'Non puoi disattivare il tuo account' }, { status: 400 })
    const { error } = await adminClient.auth.admin.updateUserById(userId, {
      ban_duration: action === 'disable' ? DISABLED_BAN_DURATION : 'none',
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  // Sostituisci GM: libera la franchigia nella stagione attiva (lo storico resta)
  if (action === 'release_franchise') {
    const { data: season } = await adminClient.from('seasons').select('id').eq('status', 'active').single()
    if (!season) return NextResponse.json({ error: 'Nessuna stagione attiva' }, { status: 400 })

    const { data: member } = await adminClient
      .from('league_members').select('id, franchise_id')
      .eq('season_id', season.id).eq('user_id', userId).maybeSingle()
    if (!member) return NextResponse.json({ error: 'Questo utente non ha una squadra nella stagione attiva' }, { status: 400 })

    const { error: delError } = await adminClient.from('league_members').delete().eq('id', member.id)
    if (delError) return NextResponse.json({ error: delError.message }, { status: 500 })

    await adminClient.from('audit_log').insert({
      event_type: 'franchise_unassigned',
      actor_id: admin.id,
      subject_id: userId,
      season_id: season.id,
      franchise_id: member.franchise_id,
      reason: 'Sostituzione GM',
    })
    return NextResponse.json({ success: true })
  }

  // Change role
  const { role } = body
  if (!role) return NextResponse.json({ error: 'role richiesto' }, { status: 400 })
  if (!['gm', 'admin'].includes(role)) return NextResponse.json({ error: 'Ruolo non valido' }, { status: 400 })
  if (userId === admin.id && role !== 'admin') return NextResponse.json({ error: 'Non puoi rimuovere i tuoi privilegi admin' }, { status: 400 })

  const { error } = await adminClient
    .from('profiles')
    .update({ role, updated_at: new Date().toISOString() })
    .eq('id', userId)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ success: true })
}

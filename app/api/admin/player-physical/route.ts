import { NextResponse } from 'next/server'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { validatePhysical } from '@/lib/players/physical'

// Altezza e peso di un giocatore: li modificano solo gli admin.
// L'altezza decide il livello massimo dei cartellini nel GM Shop, quindi un GM non deve poterla cambiare.
// GET  ?q=nome → cerca giocatori (max 20) con altezza/peso attuali; ?missing=1 → solo senza altezza o peso
// PATCH { slug, heightInches, weightLbs } → aggiorna

async function requireAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  return data?.role === 'admin' ? user : null
}

type Row = { slug: string; data: { name?: string; height?: string; weight?: string; teamType?: string } }

export async function GET(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Non autorizzato' }, { status: 403 })
  const url = new URL(req.url)
  const q = (url.searchParams.get('q') ?? '').trim().toLowerCase()
  const missing = url.searchParams.get('missing') === '1'

  const admin = createAdminClient()
  const { data, error } = await admin.from('players').select('slug, data').limit(2000)
  if (error) return NextResponse.json({ error: 'Lettura non riuscita' }, { status: 500 })

  const rows = ((data ?? []) as Row[])
    .filter(r => (missing ? !r.data.height || !r.data.weight : true))
    .filter(r => (q ? (r.data.name ?? r.slug).toLowerCase().includes(q) : missing))
    .slice(0, 50)
    .map(r => ({ slug: r.slug, name: r.data.name ?? r.slug, height: r.data.height ?? null, weight: r.data.weight ?? null }))
  return NextResponse.json({ players: rows })
}

export async function PATCH(req: Request) {
  const adminUser = await requireAdmin()
  if (!adminUser) return NextResponse.json({ error: 'Non autorizzato' }, { status: 403 })

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object' || typeof body.slug !== 'string' || !body.slug) {
    return NextResponse.json({ error: 'Richiesta non valida' }, { status: 400 })
  }
  const physical = validatePhysical({ heightInches: body.heightInches, weightLbs: body.weightLbs })
  if ('error' in physical) return NextResponse.json({ error: physical.error }, { status: 400 })

  const admin = createAdminClient()
  const { data: row } = await admin.from('players').select('data').eq('slug', body.slug).maybeSingle()
  if (!row) return NextResponse.json({ error: 'Giocatore non trovato' }, { status: 404 })

  const { error } = await admin
    .from('players')
    .update({ data: { ...(row.data as object), height: physical.height, weight: physical.weight } })
    .eq('slug', body.slug)
  if (error) {
    console.error('player-physical update failed', error)
    return NextResponse.json({ error: 'Aggiornamento non riuscito' }, { status: 500 })
  }
  return NextResponse.json({ ok: true, height: physical.height, weight: physical.weight })
}

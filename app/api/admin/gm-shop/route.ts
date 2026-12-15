import { createClient, createAdminClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

async function requireAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  return data?.role === 'admin' ? user : null
}

// GET /api/admin/gm-shop?userId=X&seasonId=Y — list upgraded players for a GM
export async function GET(req: NextRequest) {
  const adminUser = await requireAdmin()
  if (!adminUser) return NextResponse.json({ error: 'Non autorizzato' }, { status: 403 })

  const { searchParams } = new URL(req.url)
  const userId = searchParams.get('userId')
  const seasonId = searchParams.get('seasonId')
  if (!userId || !seasonId) return NextResponse.json({ error: 'userId e seasonId obbligatori' }, { status: 400 })

  const admin = createAdminClient()

  const { data: upgrades } = await admin
    .from('gm_shop_upgrades')
    .select('player_slug')
    .eq('user_id', userId)
    .eq('season_id', seasonId)

  const playerSlugs: string[] = [...new Set<string>((upgrades ?? []).map((u: { player_slug: string }) => u.player_slug))]

  // GC spent per player (only non-cancelled transactions)
  const { data: transactions } = await admin
    .from('gm_shop_transactions')
    .select('player_slug, gc_cost')
    .eq('user_id', userId)
    .eq('season_id', seasonId)
    .is('cancelled_at', null)

  const gcByPlayer: Record<string, number> = {}
  for (const tx of (transactions ?? []) as { player_slug: string; gc_cost: number }[]) {
    gcByPlayer[tx.player_slug] = (gcByPlayer[tx.player_slug] ?? 0) + tx.gc_cost
  }

  return NextResponse.json({
    players: playerSlugs.map((slug: string) => ({
      slug,
      displayName: slug.replace(/-/g, ' '),
      gcSpent: gcByPlayer[slug] ?? 0,
    }))
  })
}

// DELETE /api/admin/gm-shop — remove upgrades for a user+player+season and refund GC
export async function DELETE(req: NextRequest) {
  const adminUser = await requireAdmin()
  if (!adminUser) return NextResponse.json({ error: 'Non autorizzato' }, { status: 403 })

  const { userId, seasonId, playerSlug } = await req.json()
  if (!userId || !seasonId) return NextResponse.json({ error: 'userId e seasonId obbligatori' }, { status: 400 })

  const admin = createAdminClient()

  // Transazioni da annullare
  let txQuery = admin
    .from('gm_shop_transactions')
    .select('id, player_slug')
    .eq('user_id', userId)
    .eq('season_id', seasonId)
    .is('cancelled_at', null)
  if (playerSlug) txQuery = txQuery.eq('player_slug', playerSlug)
  const { data: txsToCancel, error: listErr } = await txQuery
  if (listErr) return NextResponse.json({ error: listErr.message }, { status: 500 })

  // Ogni annullamento è atomico (upgrade tolto + rimborso + transazione annullata): niente doppi rimborsi
  let totalRefund = 0
  for (const tx of (txsToCancel ?? []) as { id: string; player_slug: string }[]) {
    const { data: refunded, error } = await admin.rpc('gm_shop_cancel_transaction', {
      p_tx_id: tx.id,
      p_admin_id: adminUser.id,
      p_note: `Rimborso upgrade rimossi: ${tx.player_slug.replace(/-/g, ' ')} (admin)`,
    })
    if (error) {
      console.error('gm_shop_cancel_transaction failed', error)
      return NextResponse.json({ error: 'Annullamento non riuscito', refundedSoFar: totalRefund }, { status: 500 })
    }
    totalRefund += refunded ?? 0
  }

  return NextResponse.json({ ok: true, refunded: totalRefund })
}

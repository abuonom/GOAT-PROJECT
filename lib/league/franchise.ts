'use server'

import { createClient, createAdminClient } from '@/lib/supabase/server'
import type { Franchise } from '@/types/league'
import { isFreedByReplacement, planClaimAdjustments } from '@/lib/league/replacement'

export async function getAvailableFranchises(): Promise<{ franchises: Franchise[]; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { franchises: [], error: 'Non autenticato' }

  const { data: season } = await supabase
    .from('seasons').select('id').eq('status', 'active').single()
  if (!season) return { franchises: [], error: 'Nessuna stagione attiva' }

  // All franchises in the active league
  const { data: allFranchises } = await supabase
    .from('franchises').select('*').order('sort_order')

  // Franchises already claimed this season
  const { data: taken } = await supabase
    .from('league_members').select('franchise_id').eq('season_id', season.id)

  const takenIds = new Set((taken ?? []).map(m => m.franchise_id))
  const available = (allFranchises ?? []).filter(f => !takenIds.has(f.id))

  return { franchises: available as Franchise[] }
}

export async function claimFranchise(franchiseId: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Non autenticato' }

  const { data: season } = await supabase
    .from('seasons').select('id, league_id').eq('status', 'active').single()
  if (!season) return { error: 'Nessuna stagione attiva' }

  // Check user doesn't already have a franchise this season
  const { data: existing } = await supabase
    .from('league_members')
    .select('id').eq('user_id', user.id).eq('season_id', season.id).single()
  if (existing) return { error: 'Hai già una franchigia assegnata questa stagione' }

  // Check franchise belongs to the same league and isn't taken
  const admin = createAdminClient()

  const { data: franchise } = await admin
    .from('franchises').select('id, league_id').eq('id', franchiseId).single()
  if (!franchise) return { error: 'Franchigia non trovata' }
  if (franchise.league_id !== season.league_id) return { error: 'Franchigia non appartenente a questa lega' }

  const { data: alreadyTaken } = await admin
    .from('league_members')
    .select('id').eq('season_id', season.id).eq('franchise_id', franchiseId).single()
  if (alreadyTaken) return { error: 'Questa franchigia è già stata scelta da un altro GM' }

  const { error } = await admin.from('league_members').insert({
    league_id: season.league_id,
    season_id: season.id,
    user_id: user.id,
    franchise_id: franchiseId,
  })

  if (error) {
    if (error.code === '23505') return { error: 'Questa franchigia è già stata scelta da un altro GM' }
    return { error: error.message }
  }

  // Subentro: la franchigia era stata liberata da un altro GM nella stagione attiva?
  const { data: franchiseEvents } = await admin
    .from('audit_log')
    .select('event_type, created_at')
    .eq('season_id', season.id)
    .eq('franchise_id', franchiseId)
    .in('event_type', ['franchise_assigned', 'franchise_unassigned'])
  const replacement = isFreedByReplacement(franchiseEvents ?? [])

  // Allinea i GC: il GM riceve quelli della franchigia (partite già inserite) + bonus se subentra
  const { data: gcTotal } = await admin.rpc('franchise_gc_earned', {
    p_franchise_id: franchiseId,
    p_season_id: season.id,
  })
  const { data: balance } = await admin.rpc('get_gc_balance', { p_user_id: user.id, p_season_id: season.id })
  const adjustments = planClaimAdjustments({
    franchiseEarned: gcTotal ?? 0,
    balance: balance ?? 0,
    replacement,
  })
  for (const adj of adjustments) {
    await admin.from('gm_credit_ledger').insert({
      season_id: season.id,
      user_id: user.id,
      amount: adj.amount,
      type: 'adjustment',
      note: adj.note,
      created_by: user.id,
    })
  }

  // Traccia la presa: chiude l'eventuale "franchigia libera" e non riconcede il bonus
  await admin.from('audit_log').insert({
    event_type: 'franchise_assigned',
    actor_id: user.id,
    subject_id: user.id,
    season_id: season.id,
    franchise_id: franchiseId,
    new_value: { replacement, bonus_gc: replacement ? 5 : 0 },
  })
  return {}
}

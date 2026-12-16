import { createAdminClient, createClient } from '@/lib/supabase/server'
import { todayInRome } from './availability'
import { buildSeriesView, sideOf } from './views'
import type { AvailabilityRow, Round, RoundKind, Series, SeriesView, Side } from './types'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface PlayoffUser {
  id: string
  isAdmin: boolean
}

export interface FranchiseRef {
  id: string
  name: string
}

/** L'utente collegato, con il ruolo letto dal database (mai dal browser). */
export async function getPlayoffUser(): Promise<PlayoffUser | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  return { id: user.id, isAdmin: profile?.role === 'admin' }
}

export async function getActiveSeasonId(admin: any): Promise<string | null> {
  const { data } = await admin.from('seasons').select('id').eq('status', 'active').single()
  return data?.id ?? null
}

export async function getMyFranchiseId(admin: any, userId: string, seasonId: string): Promise<string | null> {
  const { data } = await admin
    .from('league_members').select('franchise_id').eq('user_id', userId).eq('season_id', seasonId).maybeSingle()
  return data?.franchise_id ?? null
}

export async function loadFranchises(admin: any): Promise<FranchiseRef[]> {
  const { data } = await admin.from('franchises').select('id, name').order('sort_order')
  return (data ?? []) as FranchiseRef[]
}

function toRound(row: any): Round {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind as RoundKind,
    sortOrder: row.sort_order,
    startDate: row.start_date,
    durationDays: row.duration_days,
  }
}

function toSeries(row: any, names: Map<string, string>): Series {
  return {
    id: row.id,
    roundId: row.round_id,
    franchiseAId: row.franchise_a_id,
    franchiseBId: row.franchise_b_id,
    franchiseA: names.get(row.franchise_a_id) ?? '?',
    franchiseB: names.get(row.franchise_b_id) ?? '?',
    bestOf: row.best_of,
    played: row.played,
    startDate: row.start_date,
  }
}

export async function loadRounds(admin: any, seasonId: string): Promise<Round[]> {
  const { data } = await admin
    .from('playoff_rounds').select('*').eq('season_id', seasonId)
    .order('start_date').order('sort_order')
  return (data ?? []).map(toRound)
}

export async function loadSeries(admin: any, roundIds: string[], franchises: FranchiseRef[]): Promise<Series[]> {
  if (roundIds.length === 0) return []
  const { data } = await admin.from('playoff_series').select('*').in('round_id', roundIds).order('created_at')
  const names = new Map(franchises.map(f => [f.id, f.name]))
  return (data ?? []).map((row: any) => toSeries(row, names))
}

export async function loadAvailabilityRows(admin: any, seriesIds: string[]): Promise<Map<string, AvailabilityRow[]>> {
  const bySeries = new Map<string, AvailabilityRow[]>()
  if (seriesIds.length === 0) return bySeries
  const { data } = await admin
    .from('series_availability').select('series_id, side, day, hours, confirmed_at').in('series_id', seriesIds)
  for (const row of (data ?? []) as any[]) {
    const list = bySeries.get(row.series_id) ?? []
    list.push({ side: row.side as Side, day: row.day, hours: row.hours, confirmed: row.confirmed_at !== null })
    bySeries.set(row.series_id, list)
  }
  return bySeries
}

export interface PlayoffSnapshot {
  rounds: Round[]
  views: SeriesView[]
  myFranchiseId: string | null
  isAdmin: boolean
  today: string
  /** Elenco franchigie per il bracket: solo per l'admin. */
  franchises: FranchiseRef[]
}

/**
 * Tutto ciò che la pagina deve mostrare a `user`. Il GM vede solo le sue serie; l'admin le vede tutte
 * ma, come chiunque, non vede mai le ore di un GM che non ha ancora confermato insieme all'avversario.
 */
export async function loadSnapshot(user: PlayoffUser): Promise<PlayoffSnapshot | null> {
  const admin = createAdminClient()
  const seasonId = await getActiveSeasonId(admin)
  if (!seasonId) return null

  const [franchises, myFranchiseId, allRounds] = await Promise.all([
    loadFranchises(admin),
    getMyFranchiseId(admin, user.id, seasonId),
    loadRounds(admin, seasonId),
  ])

  const allSeries = await loadSeries(admin, allRounds.map(r => r.id), franchises)
  const visibleSeries = user.isAdmin
    ? allSeries
    : allSeries.filter(s => sideOf(s, myFranchiseId) !== null)
  const rows = await loadAvailabilityRows(admin, visibleSeries.map(s => s.id))

  const today = todayInRome()
  const roundById = new Map(allRounds.map(r => [r.id, r]))
  const views = visibleSeries.flatMap(series => {
    const round = roundById.get(series.roundId)
    if (!round) return []
    return [buildSeriesView({
      series, round, rows: rows.get(series.id) ?? [], mySide: sideOf(series, myFranchiseId), today,
    })]
  })

  const roundsWithSeries = user.isAdmin ? allRounds : allRounds.filter(r => views.some(v => v.series.roundId === r.id))
  return { rounds: roundsWithSeries, views, myFranchiseId, isAdmin: user.isAdmin, today, franchises: user.isAdmin ? franchises : [] }
}

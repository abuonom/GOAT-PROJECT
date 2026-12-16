import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { addDays } from '@/lib/playoffs/availability'
import { SEASON_3_CALENDAR, MAX_BEST_OF, MAX_ROUND_DAYS, MIN_BEST_OF, MIN_ROUND_DAYS } from '@/lib/playoffs/config'
import { getActiveSeasonId, getPlayoffUser } from '@/lib/playoffs/server'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)
// Data di calendario reale (rifiuta 2026-02-31) e in un intervallo sensato.
const isDate = (v: unknown): v is string =>
  typeof v === 'string' && ISO_DATE.test(v) && new Date(v + 'T00:00:00Z').toISOString().startsWith(v)
  && v >= '2020-01-01' && v <= '2100-12-31'
const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status })

async function requireAdmin() {
  const user = await getPlayoffUser()
  return user?.isAdmin ? user : null
}

type Body = Record<string, unknown>

// Un solo endpoint per l'admin: { action, ... }. Nessuna azione tocca le ore dei GM e nessuna toglie una conferma.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return bad('Non autorizzato', 403)

  let body: Body
  try {
    const parsed = await req.json()
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return bad('Richiesta non valida')
    body = parsed as Body
  } catch {
    return bad('Richiesta non valida')
  }

  const admin = createAdminClient()
  const seasonId = await getActiveSeasonId(admin)
  if (!seasonId) return bad('Nessuna stagione attiva', 404)

  switch (body.action) {
    case 'load-calendar': return loadCalendar(admin, seasonId)
    case 'add-round': return addRound(admin, seasonId, body)
    case 'update-round': return updateRound(admin, seasonId, body)
    case 'delete-round': return deleteRound(admin, seasonId, body)
    case 'add-series': return addSeries(admin, seasonId, body)
    case 'update-series': return updateSeries(admin, seasonId, body)
    case 'delete-series': return deleteSeries(admin, seasonId, body)
    default: return bad('Azione sconosciuta')
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */

async function loadCalendar(admin: any, seasonId: string) {
  const { count } = await admin.from('playoff_rounds').select('id', { count: 'exact', head: true }).eq('season_id', seasonId)
  if ((count ?? 0) > 0) return bad('Ci sono già dei turni: elimina o modifica quelli esistenti', 409)

  const rows = SEASON_3_CALENDAR.map((r, index) => ({
    season_id: seasonId, kind: r.kind, name: r.name, sort_order: index, start_date: r.startDate, duration_days: r.durationDays,
  }))
  const { error } = await admin.from('playoff_rounds').insert(rows)
  if (error) return fail('load-calendar', error)
  return NextResponse.json({ ok: true })
}

async function addRound(admin: any, seasonId: string, body: Body) {
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name || name.length > 60) return bad('Nome non valido')
  if (body.kind !== 'playoff' && body.kind !== 'cup') return bad('Tipo non valido')
  if (!isDate(body.startDate)) return bad('Data non valida')
  if (!isInt(body.durationDays, MIN_ROUND_DAYS, MAX_ROUND_DAYS)) return bad('Durata non valida')

  const { count } = await admin.from('playoff_rounds').select('id', { count: 'exact', head: true }).eq('season_id', seasonId)
  const { error } = await admin.from('playoff_rounds').insert({
    season_id: seasonId, kind: body.kind, name, sort_order: count ?? 0, start_date: body.startDate, duration_days: body.durationDays,
  })
  if (error) return fail('add-round', error)
  return NextResponse.json({ ok: true })
}

async function ownedRound(admin: any, seasonId: string, id: unknown) {
  if (!isUuid(id)) return null
  const { data } = await admin.from('playoff_rounds').select('id, start_date, duration_days').eq('id', id).eq('season_id', seasonId).maybeSingle()
  return data as { id: string; start_date: string; duration_days: number } | null
}

async function updateRound(admin: any, seasonId: string, body: Body) {
  const round = await ownedRound(admin, seasonId, body.id)
  if (!round) return bad('Turno non trovato', 404)

  const patch: Record<string, unknown> = {}
  if (body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 60) return bad('Nome non valido')
    patch.name = name
  }
  if (body.startDate !== undefined) {
    if (!isDate(body.startDate)) return bad('Data non valida')
    patch.start_date = body.startDate
  }
  if (body.durationDays !== undefined) {
    if (!isInt(body.durationDays, MIN_ROUND_DAYS, MAX_ROUND_DAYS)) return bad('Durata non valida')
    patch.duration_days = body.durationDays
  }
  if (Object.keys(patch).length === 0) return bad('Nessuna modifica')

  // Cambiare data o durata sposta i giorni delle disponibilità già inserite: lo si impedisce se esistono.
  if (patch.start_date !== undefined || patch.duration_days !== undefined) {
    if (await roundHasAvailability(admin, round.id)) {
      return bad('Il turno ha già disponibilità inserite: date e durata non si possono più cambiare', 409)
    }
  }

  // Nessuna serie del turno può restare con un inizio anticipato fuori dal nuovo intervallo.
  const nextStart = (patch.start_date as string | undefined) ?? round.start_date
  const nextDays = (patch.duration_days as number | undefined) ?? round.duration_days
  if (patch.start_date !== undefined || patch.duration_days !== undefined) {
    const { data: children } = await admin.from('playoff_series').select('start_date').eq('round_id', round.id).not('start_date', 'is', null)
    const outside = (children ?? []).some((c: { start_date: string }) => !startInsideRound(c.start_date, { start_date: nextStart, duration_days: nextDays }))
    if (outside) return bad('Una serie del turno ha un inizio anticipato fuori dalle nuove date', 409)
  }

  const { error } = await admin.from('playoff_rounds').update(patch).eq('id', round.id)
  if (error) return fail('update-round', error)
  return NextResponse.json({ ok: true })
}

async function roundHasAvailability(admin: any, roundId: string): Promise<boolean> {
  const { data: series } = await admin.from('playoff_series').select('id').eq('round_id', roundId)
  const ids = (series ?? []).map((s: { id: string }) => s.id)
  if (ids.length === 0) return false
  const { count } = await admin.from('series_availability').select('series_id', { count: 'exact', head: true }).in('series_id', ids)
  return (count ?? 0) > 0
}

const CONFIRMED_MESSAGE = 'Ci sono giorni già confermati dai GM: una conferma è definitiva e non si può cancellare'

async function seriesHasConfirmedDays(admin: any, seriesId: string): Promise<boolean> {
  const { count } = await admin.from('series_availability').select('series_id', { count: 'exact', head: true })
    .eq('series_id', seriesId).not('confirmed_at', 'is', null)
  return (count ?? 0) > 0
}

async function roundHasConfirmedDays(admin: any, roundId: string): Promise<boolean> {
  const { data: series } = await admin.from('playoff_series').select('id').eq('round_id', roundId)
  const ids = (series ?? []).map((s: { id: string }) => s.id)
  if (ids.length === 0) return false
  const { count } = await admin.from('series_availability').select('series_id', { count: 'exact', head: true })
    .in('series_id', ids).not('confirmed_at', 'is', null)
  return (count ?? 0) > 0
}

/** L'inizio anticipato di una serie deve cadere dentro il suo turno. */
function startInsideRound(startDate: string, round: { start_date: string; duration_days: number }): boolean {
  return startDate >= round.start_date && startDate < addDays(round.start_date, round.duration_days)
}

async function deleteRound(admin: any, seasonId: string, body: Body) {
  const round = await ownedRound(admin, seasonId, body.id)
  if (!round) return bad('Turno non trovato', 404)
  if (await roundHasConfirmedDays(admin, round.id)) return bad(CONFIRMED_MESSAGE, 409)
  const { error } = await admin.from('playoff_rounds').delete().eq('id', round.id)
  if (error) return fail('delete-round', error)
  return NextResponse.json({ ok: true })
}

async function franchisesExist(admin: any, ids: string[]): Promise<boolean> {
  const { count } = await admin.from('franchises').select('id', { count: 'exact', head: true }).in('id', ids)
  return count === new Set(ids).size
}

async function addSeries(admin: any, seasonId: string, body: Body) {
  const round = await ownedRound(admin, seasonId, body.roundId)
  if (!round) return bad('Turno non trovato', 404)
  if (!isUuid(body.franchiseAId) || !isUuid(body.franchiseBId) || body.franchiseAId === body.franchiseBId) return bad('Franchigie non valide')
  if (!isInt(body.bestOf, MIN_BEST_OF, MAX_BEST_OF)) return bad('Formato non valido')
  if (body.startDate != null && (!isDate(body.startDate) || !startInsideRound(body.startDate, round))) return bad('L\'inizio deve cadere dentro il turno')
  if (!(await franchisesExist(admin, [body.franchiseAId, body.franchiseBId]))) return bad('Franchigia non trovata', 404)

  const { error } = await admin.from('playoff_series').insert({
    round_id: round.id, franchise_a_id: body.franchiseAId, franchise_b_id: body.franchiseBId,
    best_of: body.bestOf, start_date: body.startDate ?? null,
  })
  if (error) return fail('add-series', error)
  return NextResponse.json({ ok: true })
}

async function ownedSeries(admin: any, seasonId: string, id: unknown) {
  if (!isUuid(id)) return null
  const { data } = await admin
    .from('playoff_series').select('id, round_id, franchise_a_id, franchise_b_id, playoff_rounds!inner(season_id)')
    .eq('id', id).eq('playoff_rounds.season_id', seasonId).maybeSingle()
  return data as { id: string; round_id: string; franchise_a_id: string; franchise_b_id: string } | null
}

async function updateSeries(admin: any, seasonId: string, body: Body) {
  const series = await ownedSeries(admin, seasonId, body.id)
  if (!series) return bad('Serie non trovata', 404)

  const patch: Record<string, unknown> = {}
  if (body.franchiseAId !== undefined || body.franchiseBId !== undefined) {
    const a = body.franchiseAId ?? series.franchise_a_id
    const b = body.franchiseBId ?? series.franchise_b_id
    if (!isUuid(a) || !isUuid(b) || a === b) return bad('Franchigie non valide')
    if (!(await franchisesExist(admin, [a, b]))) return bad('Franchigia non trovata', 404)
    patch.franchise_a_id = a
    patch.franchise_b_id = b
  }
  if (body.bestOf !== undefined) {
    if (!isInt(body.bestOf, MIN_BEST_OF, MAX_BEST_OF)) return bad('Formato non valido')
    patch.best_of = body.bestOf
  }
  if (body.played !== undefined) {
    if (typeof body.played !== 'boolean') return bad('Valore non valido')
    patch.played = body.played
  }
  if (body.startDate !== undefined) {
    if (body.startDate !== null) {
      const { data: round } = await admin.from('playoff_rounds').select('start_date, duration_days').eq('id', series.round_id).single()
      if (!isDate(body.startDate) || !round || !startInsideRound(body.startDate, round)) return bad('L\'inizio deve cadere dentro il turno')
    }
    patch.start_date = body.startDate
  }
  if (Object.keys(patch).length === 0) return bad('Nessuna modifica')

  // Le ore appartengono ai GM della coppia: cambiare squadre o data con orari già inseriti li darebbe a chi non li ha scritti.
  if (patch.franchise_a_id !== undefined || patch.start_date !== undefined) {
    const { count } = await admin.from('series_availability').select('series_id', { count: 'exact', head: true }).eq('series_id', series.id)
    if ((count ?? 0) > 0) return bad('La serie ha già disponibilità inserite: squadre e data non si possono più cambiare', 409)
  }

  const { error } = await admin.from('playoff_series').update(patch).eq('id', series.id)
  if (error) return fail('update-series', error)
  return NextResponse.json({ ok: true })
}

async function deleteSeries(admin: any, seasonId: string, body: Body) {
  const series = await ownedSeries(admin, seasonId, body.id)
  if (!series) return bad('Serie non trovata', 404)
  if (await seriesHasConfirmedDays(admin, series.id)) return bad(CONFIRMED_MESSAGE, 409)
  const { error } = await admin.from('playoff_series').delete().eq('id', series.id)
  if (error) return fail('delete-series', error)
  return NextResponse.json({ ok: true })
}

function fail(action: string, error: unknown) {
  console.error(`admin/playoffs ${action} failed`, error)
  return NextResponse.json({ error: 'Operazione non riuscita' }, { status: 500 })
}

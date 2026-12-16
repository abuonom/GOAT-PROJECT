import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { isValidHoursText, isWindowOver, seriesWindow, todayInRome } from '@/lib/playoffs/availability'
import { getActiveSeasonId, getMyFranchiseId, getPlayoffUser } from '@/lib/playoffs/server'
import { sideOf } from '@/lib/playoffs/views'

export const dynamic = 'force-dynamic'

const MAX_DAYS_PER_REQUEST = 14
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface DayInput {
  day: number
  hours: string
  confirm: boolean
}

function parseDays(raw: unknown): DayInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_DAYS_PER_REQUEST) return null
  const seen = new Set<number>()
  const days: DayInput[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) return null
    const { day, hours, confirm } = item as Record<string, unknown>
    if (!Number.isInteger(day) || (day as number) < 0 || (day as number) >= MAX_DAYS_PER_REQUEST) return null
    if (!isValidHoursText(hours) || seen.has(day as number)) return null
    seen.add(day as number)
    days.push({ day: day as number, hours, confirm: confirm === true })
  }
  return days.sort((x, y) => x.day - y.day)
}

// POST /api/playoffs/availability { seriesId, days: [{ day, hours, confirm }] }
// Salva (ed eventualmente conferma) le ore del GM loggato per la SUA franchigia. Un giorno confermato non si tocca più.
export async function POST(req: NextRequest) {
  const user = await getPlayoffUser()
  if (!user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })

  let body: { seriesId?: unknown; days?: unknown }
  try {
    const parsed = await req.json()
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return NextResponse.json({ error: 'Richiesta non valida' }, { status: 400 })
    }
    body = parsed
  } catch {
    return NextResponse.json({ error: 'Richiesta non valida' }, { status: 400 })
  }

  const seriesId = typeof body.seriesId === 'string' && UUID.test(body.seriesId) ? body.seriesId : null
  const days = parseDays(body.days)
  if (!seriesId || !days) return NextResponse.json({ error: 'Dati non validi' }, { status: 400 })

  const admin = createAdminClient()
  const seasonId = await getActiveSeasonId(admin)
  if (!seasonId) return NextResponse.json({ error: 'Nessuna stagione attiva' }, { status: 404 })

  const myFranchiseId = await getMyFranchiseId(admin, user.id, seasonId)
  if (!myFranchiseId) return NextResponse.json({ error: 'Non hai una franchigia' }, { status: 403 })

  const { data: series } = await admin
    .from('playoff_series')
    .select('id, round_id, franchise_a_id, franchise_b_id, start_date, played')
    .eq('id', seriesId).maybeSingle()
  if (!series) return NextResponse.json({ error: 'Serie non trovata' }, { status: 404 })

  const side = sideOf({ franchiseAId: series.franchise_a_id, franchiseBId: series.franchise_b_id }, myFranchiseId)
  if (!side) return NextResponse.json({ error: 'Non è la tua serie' }, { status: 403 })

  const { data: round } = await admin
    .from('playoff_rounds')
    .select('season_id, start_date, duration_days')
    .eq('id', series.round_id).maybeSingle()
  if (!round || round.season_id !== seasonId) return NextResponse.json({ error: 'Turno non trovato' }, { status: 404 })

  const window = seriesWindow(
    { startDate: round.start_date, durationDays: round.duration_days },
    { startDate: series.start_date },
  )
  if (series.played) return NextResponse.json({ error: 'Serie già giocata' }, { status: 409 })
  if (isWindowOver(window.startDate, window.days, todayInRome())) {
    return NextResponse.json({ error: 'La finestra di questa serie è conclusa' }, { status: 409 })
  }
  if (days.some(d => d.day >= window.days)) return NextResponse.json({ error: 'Giorno fuori dalla finestra' }, { status: 400 })

  const { error } = await admin.rpc('playoff_save_days', { p_series_id: seriesId, p_side: side, p_days: days })
  if (error) {
    if (error.message?.includes('DAY_CONFIRMED')) {
      return NextResponse.json({ error: 'Uno dei giorni è già confermato e non si può più modificare' }, { status: 409 })
    }
    console.error('playoff_save_days failed', error)
    return NextResponse.json({ error: 'Salvataggio non riuscito' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}

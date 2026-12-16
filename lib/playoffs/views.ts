import {
  decodeHours,
  isWindowOver,
  normalizeConfirmed,
  seriesReport,
  seriesWindow,
} from './availability'
import type { AvailabilityRow, Availability, Round, Series, SeriesView, Side } from './types'

interface BuildInput {
  series: Series
  round: Round
  /** Righe di series_availability di questa serie (entrambi i lati). */
  rows: readonly AvailabilityRow[]
  /** Il lato di chi guarda, o null (admin che non gioca la serie). */
  mySide: Side | null
  /** Oggi in Italia, YYYY-MM-DD. */
  today: string
}

function sideAvailability(rows: readonly AvailabilityRow[], side: Side, days: number): { avail: Availability; confirmed: boolean[]; hours: string[] } {
  const bySide = rows.filter(r => r.side === side && r.day >= 0 && r.day < days)
  const avail: Availability = Array.from({ length: days }, (_, day) => decodeHours(bySide.find(r => r.day === day)?.hours))
  const confirmed = normalizeConfirmed(
    Array.from({ length: days }, (_, day) => bySide.find(r => r.day === day)?.confirmed === true),
    days,
  )
  const hours = Array.from({ length: days }, (_, day) => bySide.find(r => r.day === day)?.hours ?? '0'.repeat(24))
  return { avail, confirmed, hours }
}

/**
 * Costruisce ciò che il browser può vedere di una serie.
 * Le ore dell'altro GM non entrano mai nel risultato: solo gli orari in comune dei giorni confermati da
 * entrambi e, a finestra conclusa, l'esito (punteggi e finestre in comune).
 */
export function buildSeriesView({ series, round, rows, mySide, today }: BuildInput): SeriesView {
  const { startDate, days } = seriesWindow(round, series)
  const a = sideAvailability(rows, 'A', days)
  const b = sideAvailability(rows, 'B', days)
  const report = seriesReport(series, { durationDays: days }, a.avail, b.avail, a.confirmed, b.confirmed)
  const over = isWindowOver(startDate, days, today)
  const mine = mySide === 'A' ? a : mySide === 'B' ? b : null

  return {
    series,
    windowStart: startDate,
    windowDays: days,
    over,
    mySide,
    myHours: mine ? mine.hours : [],
    myConfirmed: mine ? mine.confirmed : [],
    confirmedDaysA: report.confirmedDaysA,
    confirmedDaysB: report.confirmedDaysB,
    revealedDays: report.revealedDays,
    revealedWindows: report.revealedWindows,
    pendingDays: report.pendingDays,
    result: over
      ? {
          scoreA: report.scoreA,
          scoreB: report.scoreB,
          windows: report.windows,
          mostAvailable: report.mostAvailable,
          noInputA: report.noInputA,
          noInputB: report.noInputB,
        }
      : null,
  }
}

/** Il lato (A/B) di una franchigia in una serie, o null se non gioca. */
export function sideOf(series: Pick<Series, 'franchiseAId' | 'franchiseBId'>, franchiseId: string | null): Side | null {
  if (!franchiseId) return null
  if (series.franchiseAId === franchiseId) return 'A'
  if (series.franchiseBId === franchiseId) return 'B'
  return null
}

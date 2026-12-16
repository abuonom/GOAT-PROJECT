import { HOUR_WEIGHTS, HOURS_PER_DAY, MAX_ROUND_DAYS } from './config'

/** Il database accetta i giorni 0-13: nessuna finestra può essere più lunga. */
const MAX_WINDOW_DAYS = MAX_ROUND_DAYS
import type { Availability, CommonWindow, Round, Series, SeriesReport } from './types'

export function emptyAvailability(days: number): Availability {
  return Array.from({ length: days }, () => Array<boolean>(HOURS_PER_DAY).fill(false))
}

/** Porta una disponibilità alla lunghezza esatta della finestra (giorni mancanti vuoti, in più scartati). */
export function normalizeAvailability(avail: Availability | undefined, days: number): Availability {
  return Array.from({ length: days }, (_, day) =>
    Array.from({ length: HOURS_PER_DAY }, (_, hour) => avail?.[day]?.[hour] === true),
  )
}

export function toggleHour(avail: Availability, day: number, hour: number): Availability {
  return avail.map((hours, d) => (d === day ? hours.map((free, h) => (h === hour ? !free : free)) : hours))
}

/** Imposta tutte le ore con peso > `minWeight` di un giorno (o di tutti, se `day` è null) a `value`. */
export function setHours(avail: Availability, day: number | null, value: boolean, minWeight = 0): Availability {
  return avail.map((hours, d) =>
    day === null || d === day ? hours.map((free, h) => (HOUR_WEIGHTS[h] > minWeight ? value : free)) : hours,
  )
}

/** Tutte le sere (ore con peso massimo) di un giorno, o di tutti i giorni se `day` è null. */
export function fillEvenings(avail: Availability, day: number | null): Availability {
  const eveningWeight = Math.max(...HOUR_WEIGHTS)
  return avail.map((hours, d) =>
    day === null || d === day ? hours.map((free, h) => (HOUR_WEIGHTS[h] === eveningWeight ? true : free)) : hours,
  )
}

export function clearAvailability(avail: Availability): Availability {
  return avail.map(hours => hours.map(() => false))
}

export function weightedScore(avail: Availability): number {
  return avail.reduce(
    (total, hours) => total + hours.reduce((sum, free, hour) => (free ? sum + HOUR_WEIGHTS[hour] : sum), 0),
    0,
  )
}

export function hasAnyHour(avail: Availability): boolean {
  return avail.some(hours => hours.some(Boolean))
}

/**
 * Finestre di ore libere per entrambi i GM. Le ore con peso 0 (notte) non contano mai come slot in comune.
 * Le finestre sono ore consecutive nello stesso giorno.
 */
export function commonWindows(a: Availability, b: Availability, days: number): CommonWindow[] {
  const windows: CommonWindow[] = []

  for (let day = 0; day < days; day++) {
    let startHour = -1
    let weight = 0

    // L'ora HOURS_PER_DAY è una sentinella: chiude la finestra ancora aperta a fine giornata.
    for (let hour = 0; hour <= HOURS_PER_DAY; hour++) {
      const isCommon = hour < HOURS_PER_DAY && a[day]?.[hour] === true && b[day]?.[hour] === true && HOUR_WEIGHTS[hour] > 0

      if (isCommon) {
        if (startHour < 0) startHour = hour
        weight += HOUR_WEIGHTS[hour]
      } else if (startHour >= 0) {
        windows.push({ day, startHour, endHour: hour, weight })
        startHour = -1
        weight = 0
      }
    }
  }

  return windows
}

export function normalizeConfirmed(flags: boolean[] | undefined, days: number): boolean[] {
  return Array.from({ length: days }, (_, day) => flags?.[day] === true)
}

/** Giorni confermati da entrambi i GM: solo da lì gli orari in comune diventano visibili. */
export function revealedDays(confirmedA: boolean[], confirmedB: boolean[]): boolean[] {
  return confirmedA.map((confirmed, day) => confirmed && confirmedB[day] === true)
}

/**
 * Un giorno confermato non si modifica più: ripristina in `next` i giorni confermati di `prev`.
 * Vale anche per le azioni di gruppo ("tutte le sere", "cancella tutto").
 */
export function lockConfirmedDays(prev: Availability, next: Availability, confirmed: boolean[]): Availability {
  return next.map((hours, day) => (confirmed[day] ? prev[day] : hours))
}

export function windowsOnDays(windows: CommonWindow[], days: boolean[]): CommonWindow[] {
  return windows.filter(w => days[w.day] === true)
}

export function summarizeWindows(windows: CommonWindow[]): { hours: number; score: number } {
  return {
    hours: windows.reduce((sum, w) => sum + (w.endHour - w.startHour), 0),
    score: windows.reduce((sum, w) => sum + w.weight, 0),
  }
}

/** `round.durationDays` è la lunghezza della finestra effettiva della serie (vedi `seriesWindow`). */
export function seriesReport(
  series: Pick<Series, 'id'>,
  round: Pick<Round, 'durationDays'>,
  availA?: Availability,
  availB?: Availability,
  confirmedA?: boolean[],
  confirmedB?: boolean[],
): SeriesReport {
  const days = round.durationDays
  const a = normalizeAvailability(availA, days)
  const b = normalizeAvailability(availB, days)
  const windows = commonWindows(a, b, days)
  const scoreA = weightedScore(a)
  const scoreB = weightedScore(b)
  const flagsA = normalizeConfirmed(confirmedA, days)
  const flagsB = normalizeConfirmed(confirmedB, days)
  const revealed = revealedDays(flagsA, flagsB)
  const { hours, score } = summarizeWindows(windows)

  return {
    seriesId: series.id,
    scoreA,
    scoreB,
    windows,
    commonHours: hours,
    commonScore: score,
    mostAvailable: scoreA === scoreB ? 'tie' : scoreA > scoreB ? 'A' : 'B',
    noInputA: !hasAnyHour(a),
    noInputB: !hasAnyHour(b),
    revealedDays: revealed,
    revealedWindows: windowsOnDays(windows, revealed),
    pendingDays: revealed.filter(r => !r).length,
    confirmedDaysA: flagsA.filter(Boolean).length,
    confirmedDaysB: flagsB.filter(Boolean).length,
  }
}

const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab']

// Mezzogiorno UTC: nessun salto di giorno con i cambi d'ora o il fuso del browser.
function noonUtc(isoDate: string, plusDays = 0): Date {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + plusDays, 12))
}

/** Somma `days` giorni a una data YYYY-MM-DD e restituisce YYYY-MM-DD. */
export function addDays(isoDate: string, days: number): string {
  return noonUtc(isoDate, days).toISOString().slice(0, 10)
}

/** Giorni di calendario tra due date YYYY-MM-DD (to - from). */
export function daysBetween(from: string, to: string): number {
  return Math.round((noonUtc(to).getTime() - noonUtc(from).getTime()) / 86_400_000)
}

/** Etichetta del giorno `dayIndex` di una finestra che inizia a `startDate` (YYYY-MM-DD), es. "Gio 12/12". */
export function dayLabel(startDate: string, dayIndex: number): string {
  const date = noonUtc(startDate, dayIndex)
  const dd = String(date.getUTCDate()).padStart(2, '0')
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0')
  return `${WEEKDAYS[date.getUTCDay()]} ${dd}/${mm}`
}

export function formatWindow(startDate: string, w: CommonWindow): string {
  const pad = (h: number) => `${String(h).padStart(2, '0')}:00`
  return `${dayLabel(startDate, w.day)} ${pad(w.startHour)}-${pad(w.endHour)}`
}

/** La finestra è conclusa se `today` (YYYY-MM-DD) è oltre l'ultimo giorno. */
export function isWindowOver(startDate: string, days: number, today: string): boolean {
  return daysBetween(startDate, today) >= days
}

/** Data di oggi in Italia (YYYY-MM-DD): le date dei turni sono giorni di calendario italiani, il server gira in UTC. */
export function todayInRome(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now)
}

/**
 * Finestra effettiva di una serie: parte dall'eventuale `startDate` della serie (in Coppa chi si qualifica
 * può giocare subito) o da quella del turno, e finisce con il turno.
 */
export function seriesWindow(
  round: Pick<Round, 'startDate' | 'durationDays'>,
  series: Pick<Series, 'startDate'>,
): { startDate: string; days: number } {
  const roundEnd = addDays(round.startDate, round.durationDays)
  const startDate = series.startDate ?? round.startDate
  // Un inizio dopo la fine del turno non ha senso: la finestra resta comunque di almeno un giorno.
  return { startDate, days: Math.min(MAX_WINDOW_DAYS, Math.max(1, daysBetween(startDate, roundEnd))) }
}

/** Le 24 ore di un giorno come stringa di '0'/'1' (formato salvato nel database). */
export function encodeHours(hours: boolean[]): string {
  return Array.from({ length: HOURS_PER_DAY }, (_, hour) => (hours[hour] === true ? '1' : '0')).join('')
}

export function decodeHours(text: string | undefined | null): boolean[] {
  return Array.from({ length: HOURS_PER_DAY }, (_, hour) => text?.[hour] === '1')
}

/** Ore valide da mandare al database: 24 caratteri '0'/'1'. */
export function isValidHoursText(value: unknown): value is string {
  return typeof value === 'string' && /^[01]{24}$/.test(value)
}

export interface DayPayload {
  day: number
  hours: string
  confirm: boolean
}

/**
 * Giorni da mandare al server per salvare la bozza del GM. I giorni già confermati non si rimandano mai;
 * `confirmDays` indica quali giorni (tra quelli non ancora confermati) vanno confermati ora.
 */
export function buildSavePayload(
  draft: Availability,
  alreadyConfirmed: boolean[],
  confirmDays: ReadonlySet<number>,
): DayPayload[] {
  return draft.flatMap((hours, day) =>
    alreadyConfirmed[day] ? [] : [{ day, hours: encodeHours(hours), confirm: confirmDays.has(day) }],
  )
}

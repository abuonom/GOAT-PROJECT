export const HOURS_PER_DAY = 24

const NIGHT_END = 8
const EVENING_START = 18
const NIGHT_WEIGHT = 0
const DAY_WEIGHT = 1
const EVENING_WEIGHT = 3

/** Peso di ogni ora (indice = ora del giorno). Dopo le 18 pesa di più: di giorno si lavora. */
export const HOUR_WEIGHTS: readonly number[] = Array.from({ length: HOURS_PER_DAY }, (_, hour) => {
  if (hour < NIGHT_END) return NIGHT_WEIGHT
  if (hour < EVENING_START) return DAY_WEIGHT
  return EVENING_WEIGHT
})

export interface CalendarRound {
  name: string
  kind: 'playoff' | 'cup'
  startDate: string
  durationDays: number
}

/**
 * Calendario della 3ª stagione (date in giorni di calendario italiani, primo e ultimo giorno inclusi).
 * L'admin lo carica con un click dalla pagina del bracket e poi può ritoccare le date.
 * In Coppa chi si qualifica può già giocare senza attendere la fine del turno precedente.
 */
export const SEASON_3_CALENDAR: readonly CalendarRound[] = [
  { name: 'Coppa · Ottavi', kind: 'cup', startDate: '2026-12-31', durationDays: 4 },
  { name: 'Coppa · Quarti', kind: 'cup', startDate: '2027-01-04', durationDays: 3 },
  { name: 'Coppa · Semifinali', kind: 'cup', startDate: '2027-01-07', durationDays: 2 },
  { name: 'Coppa · Finale', kind: 'cup', startDate: '2027-01-09', durationDays: 2 },
  { name: 'Play-In', kind: 'playoff', startDate: '2027-01-11', durationDays: 2 },
  { name: 'Playoff · Primo turno', kind: 'playoff', startDate: '2027-01-13', durationDays: 4 },
  { name: 'Playoff · Secondo turno', kind: 'playoff', startDate: '2027-01-17', durationDays: 3 },
  { name: 'Playoff · Terzo turno', kind: 'playoff', startDate: '2027-01-20', durationDays: 3 },
  { name: 'Playoff · Finali', kind: 'playoff', startDate: '2027-01-23', durationDays: 3 },
]

export const MIN_ROUND_DAYS = 1
export const MAX_ROUND_DAYS = 14
export const MIN_BEST_OF = 1
export const MAX_BEST_OF = 9

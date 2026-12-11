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

export const DEFAULT_ROUNDS: ReadonlyArray<{ name: string; durationDays: number }> = [
  { name: 'Play-In', durationDays: 2 },
  { name: 'Primo turno', durationDays: 4 },
  { name: 'Secondo turno', durationDays: 3 },
  { name: 'Finali', durationDays: 3 },
]

export const MIN_ROUND_DAYS = 1
export const MAX_ROUND_DAYS = 14
export const MIN_BEST_OF = 1
export const MAX_BEST_OF = 9

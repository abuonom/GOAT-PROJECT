/**
 * Altezza e peso dei giocatori. Formato dei dati NBA2K nel DB:
 * altezza `6'11"`, peso `240 lbs`.
 */

export const MIN_HEIGHT_INCHES = 60 // 5'0"
export const MAX_HEIGHT_INCHES = 90 // 7'6"
export const MIN_WEIGHT_LBS = 120
export const MAX_WEIGHT_LBS = 400

const HEIGHT_RE = /^\s*(\d)'\s*(\d{1,2})"?\s*$/
const WEIGHT_RE = /^\s*(\d{2,3})(?:\s*lbs?)?\s*$/i

export function parseHeightInches(raw: unknown): number | null {
  if (typeof raw !== 'string') return null
  const m = HEIGHT_RE.exec(raw)
  if (!m) return null
  const feet = Number(m[1])
  const inches = Number(m[2])
  if (inches > 11) return null
  return feet * 12 + inches
}

export function formatHeight(totalInches: number): string {
  return `${Math.floor(totalInches / 12)}'${totalInches % 12}"`
}

export function parseWeightLbs(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (typeof raw !== 'string') return null
  const m = WEIGHT_RE.exec(raw)
  return m ? Number(m[1]) : null
}

export function formatWeight(lbs: number): string {
  return `${lbs} lbs`
}

export type PhysicalResult = { height: string; weight: string } | { error: string }

/** Valida altezza (pollici totali) e peso (lbs) e li restituisce nel formato salvato nel DB. */
export function validatePhysical(input: {
  heightInches: unknown
  weightLbs: unknown
}): PhysicalResult {
  const { heightInches, weightLbs } = input
  if (heightInches === undefined || heightInches === null || heightInches === '') {
    return { error: 'Altezza obbligatoria' }
  }
  if (weightLbs === undefined || weightLbs === null || weightLbs === '') {
    return { error: 'Peso obbligatorio' }
  }
  if (typeof heightInches !== 'number' || !Number.isInteger(heightInches)
    || heightInches < MIN_HEIGHT_INCHES || heightInches > MAX_HEIGHT_INCHES) {
    return { error: `Altezza non valida (tra ${formatHeight(MIN_HEIGHT_INCHES)} e ${formatHeight(MAX_HEIGHT_INCHES)})` }
  }
  if (typeof weightLbs !== 'number' || !Number.isInteger(weightLbs)
    || weightLbs < MIN_WEIGHT_LBS || weightLbs > MAX_WEIGHT_LBS) {
    return { error: `Peso non valido (tra ${MIN_WEIGHT_LBS} e ${MAX_WEIGHT_LBS} lbs)` }
  }
  return { height: formatHeight(heightInches), weight: formatWeight(weightLbs) }
}

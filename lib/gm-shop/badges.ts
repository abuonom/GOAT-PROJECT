/**
 * Regole dei cartellini NBA 2K27 (4 livelli) nel GM Shop.
 * Dati da lib/gm-shop/badge-requirements-2k27.json (fonte di terzi, da verificare in gioco).
 *
 * Il valore degli attributi lo dichiara il GM a mano: qui si può bloccare solo
 * in base all'altezza del giocatore, che arriva dai dati del giocatore.
 */
import data from './badge-requirements-2k27.json'
import { parseHeightInches, formatHeight } from '@/lib/players/physical'
import { BADGE_LEVEL_UP_COST, BADGE_TIERS_2K27, BADGE_UNLOCK_COST, nextBadgeTier, type BadgeTier } from './rules'

type RawCap = 'Hall of Fame' | 'Gold' | 'Silver' | 'Bronze' | 'locked' | 'unavailable'

interface RawBadge {
  name: string
  category: string
  logic: 'AND' | 'OR' | null
  requirements: { attribute: string; key: string; bronze_silver_gold_hof: (number | null)[] }[]
  maxTierByHeight: Record<string, RawCap>
}

export interface BadgeRequirement {
  attribute: string
  key: string
  /** Soglia per ciascun livello (null = livello non raggiungibile con questo attributo). */
  thresholds: Record<BadgeTier, number | null>
}

export interface BadgeDef {
  name: string
  category: string
  logic: 'AND' | 'OR' | null
  requirements: BadgeRequirement[]
  /** Tetto per altezza, chiave in pollici totali. Assente = non equipaggiabile a quell'altezza. */
  maxTierByInches: Map<number, BadgeTier>
}

function toDef(raw: RawBadge): BadgeDef {
  const maxTierByInches = new Map<number, BadgeTier>()
  for (const [h, cap] of Object.entries(raw.maxTierByHeight)) {
    const inches = parseHeightInches(h)
    if (inches !== null && (BADGE_TIERS_2K27 as readonly string[]).includes(cap)) {
      maxTierByInches.set(inches, cap as BadgeTier)
    }
  }
  return {
    name: raw.name,
    category: raw.category,
    logic: raw.logic,
    requirements: raw.requirements.map(r => ({
      attribute: r.attribute,
      key: r.key,
      thresholds: {
        Bronze: r.bronze_silver_gold_hof[0] ?? null,
        Silver: r.bronze_silver_gold_hof[1] ?? null,
        Gold: r.bronze_silver_gold_hof[2] ?? null,
        'Hall of Fame': r.bronze_silver_gold_hof[3] ?? null,
      },
    })),
    maxTierByInches,
  }
}

const MIN_TABLE_INCHES = 69 // 5'9"
const MAX_TABLE_INCHES = 88 // 7'4"

export const BADGES: readonly BadgeDef[] = (data.badges as unknown as RawBadge[]).map(toDef)

const BY_NAME = new Map(BADGES.map(b => [b.name.toLowerCase(), b]))

export function findBadge(name: string): BadgeDef | undefined {
  return BY_NAME.get(name.trim().toLowerCase())
}

export function isBadgeTier(value: unknown): value is BadgeTier {
  return typeof value === 'string' && (BADGE_TIERS_2K27 as readonly string[]).includes(value)
}

/** Livello massimo consentito dall'altezza, o null se il cartellino non è disponibile a quell'altezza. */
export function maxTierForHeight(badge: BadgeDef, heightInches: number): BadgeTier | null {
  // La tabella copre 5'9"–7'4": fuori range si usa il bordo più vicino
  const clamped = Math.min(Math.max(heightInches, MIN_TABLE_INCHES), MAX_TABLE_INCHES)
  return badge.maxTierByInches.get(clamped) ?? null
}

export type BadgePurchase =
  | { ok: true; fromTier: BadgeTier | null; toTier: BadgeTier; cost: number }
  | { ok: false; error: string }

/**
 * Valuta l'acquisto di un cartellino.
 * `currentTier` null = il giocatore non ha il cartellino (sblocco a Bronzo, 10 GC).
 * `heightRaw` è l'altezza dai dati del giocatore (es. `6'11"`).
 */
export function evaluateBadgePurchase(params: {
  badgeName: string
  currentTier: BadgeTier | null
  heightRaw: unknown
}): BadgePurchase {
  const badge = findBadge(params.badgeName)
  if (!badge) return { ok: false, error: 'Cartellino non presente in NBA 2K27' }

  const inches = parseHeightInches(params.heightRaw)
  if (inches === null) {
    return { ok: false, error: 'Altezza del giocatore mancante: un admin deve inserirla prima di acquistare cartellini' }
  }

  const toTier: BadgeTier | null = params.currentTier === null ? 'Bronze' : nextBadgeTier(params.currentTier)
  if (!toTier) return { ok: false, error: 'Il cartellino è già al livello massimo (Hall of Fame)' }

  const cap = maxTierForHeight(badge, inches)
  if (cap === null) {
    return { ok: false, error: `${badge.name} non è disponibile a ${formatHeight(inches)}` }
  }
  if (BADGE_TIERS_2K27.indexOf(toTier) > BADGE_TIERS_2K27.indexOf(cap)) {
    return { ok: false, error: `A ${formatHeight(inches)} ${badge.name} arriva al massimo a ${cap}` }
  }

  const cost = params.currentTier === null
    ? BADGE_UNLOCK_COST
    : BADGE_LEVEL_UP_COST[params.currentTier as Exclude<BadgeTier, 'Hall of Fame'>]
  return { ok: true, fromTier: params.currentTier, toTier, cost }
}

export interface DeclaredAttribute {
  key: string
  value: number
  min: number | null
}

export type DeclarationResult = { ok: true; declared: DeclaredAttribute[] } | { ok: false; error: string }

/**
 * Controlla gli attributi dichiarati dal GM contro le soglie del livello di destinazione.
 * AND = servono tutti gli attributi richiesti, OR = ne basta uno. Il valore resta dichiarato:
 * gli admin lo verificano dopo l'acquisto.
 */
export function checkDeclaredAttributes(
  badge: BadgeDef,
  tier: BadgeTier,
  input: unknown,
): DeclarationResult {
  const required = requirementsForTier(badge, tier).filter(r => r.min !== null)
  const raw = Array.isArray(input) ? input : []
  const values = new Map<string, number>()
  for (const item of raw) {
    const { key, value } = (item ?? {}) as { key?: unknown; value?: unknown }
    if (typeof key !== 'string' || typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 99) {
      return { ok: false, error: 'Valori degli attributi non validi (0–99)' }
    }
    values.set(key, value)
  }

  const declared: DeclaredAttribute[] = []
  const met: boolean[] = []
  for (const r of required) {
    const value = values.get(r.key)
    if (value !== undefined) declared.push({ key: r.key, value, min: r.min })
    met.push(value !== undefined && value >= (r.min as number))
  }

  const satisfied = badge.logic === 'OR' ? met.some(Boolean) : met.every(Boolean)
  if (!satisfied) {
    const need = required.map(r => `${r.attribute} ${r.min}`).join(badge.logic === 'OR' ? ' oppure ' : ' e ')
    return { ok: false, error: `Attributi insufficienti per ${badge.name} ${tier}: servono ${need}` }
  }
  return { ok: true, declared }
}

/** Soglie richieste dal livello di destinazione, per mostrarle al GM e registrarle per il controllo admin. */
export function requirementsForTier(badge: BadgeDef, tier: BadgeTier): { attribute: string; key: string; min: number | null }[] {
  return badge.requirements.map(r => ({ attribute: r.attribute, key: r.key, min: r.thresholds[tier] }))
}

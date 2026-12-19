// Logica pura della sostituzione GM: nessun accesso a DB, testabile da sola.

/** GC extra per il nuovo GM che prende una franchigia lasciata libera da un altro GM. */
export const REPLACEMENT_BONUS_GC = 5

export interface FranchiseEvent {
  event_type: string
  created_at: string
}

/**
 * La franchigia è "in subentro" se l'ultimo evento di assegnazione registrato
 * è un rilascio (franchise_unassigned) non ancora seguito da una nuova presa.
 */
export function isFreedByReplacement(events: FranchiseEvent[]): boolean {
  const relevant = events
    .filter(e => e.event_type === 'franchise_unassigned' || e.event_type === 'franchise_assigned')
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  return relevant[0]?.event_type === 'franchise_unassigned'
}

export interface GcAdjustment {
  amount: number
  note: string
}

/**
 * Aggiustamenti di GC alla presa di una franchigia:
 * 1) allinea il saldo ai GC guadagnati dalla franchigia
 * 2) se è un subentro, aggiunge il bonus.
 * Le righe con importo 0 non vengono generate (il ledger richiede una nota e un importo reale).
 */
export function planClaimAdjustments(input: {
  franchiseEarned: number
  balance: number
  replacement: boolean
}): GcAdjustment[] {
  const adjustments: GcAdjustment[] = []
  const delta = input.franchiseEarned - input.balance
  if (delta !== 0) {
    adjustments.push({ amount: delta, note: 'Allineamento GC alla presa della franchigia' })
  }
  if (input.replacement) {
    adjustments.push({
      amount: REPLACEMENT_BONUS_GC,
      note: `Bonus subentro nuovo GM (+${REPLACEMENT_BONUS_GC} GC)`,
    })
  }
  return adjustments
}

/** Ban "infinito" per disattivare un account senza cancellarlo (≈100 anni). */
export const DISABLED_BAN_DURATION = '876000h'

export function isBanned(bannedUntil: string | null | undefined, now: number = Date.now()): boolean {
  if (!bannedUntil) return false
  const until = Date.parse(bannedUntil)
  return Number.isFinite(until) && until > now
}

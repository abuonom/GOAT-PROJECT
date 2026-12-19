import { describe, expect, it } from 'vitest'
import {
  REPLACEMENT_BONUS_GC,
  isBanned,
  isFreedByReplacement,
  planClaimAdjustments,
} from './replacement'

describe('isFreedByReplacement', () => {
  it('false senza eventi', () => {
    expect(isFreedByReplacement([])).toBe(false)
  })

  it('true se l ultimo evento e un rilascio', () => {
    expect(
      isFreedByReplacement([{ event_type: 'franchise_unassigned', created_at: '2026-12-19T10:00:00Z' }]),
    ).toBe(true)
  })

  it('false se dopo il rilascio c e gia stata una nuova presa', () => {
    expect(
      isFreedByReplacement([
        { event_type: 'franchise_assigned', created_at: '2026-12-20T10:00:00Z' },
        { event_type: 'franchise_unassigned', created_at: '2026-12-19T10:00:00Z' },
      ]),
    ).toBe(false)
  })

  it('true se rilasciata di nuovo dopo una presa', () => {
    expect(
      isFreedByReplacement([
        { event_type: 'franchise_unassigned', created_at: '2026-12-21T10:00:00Z' },
        { event_type: 'franchise_assigned', created_at: '2026-12-20T10:00:00Z' },
        { event_type: 'franchise_unassigned', created_at: '2026-12-19T10:00:00Z' },
      ]),
    ).toBe(true)
  })

  it('ignora eventi non legati alla franchigia', () => {
    expect(isFreedByReplacement([{ event_type: 'gc_adjustment', created_at: '2026-12-19T10:00:00Z' }])).toBe(false)
  })
})

describe('planClaimAdjustments', () => {
  it('prima presa: solo allineamento', () => {
    expect(planClaimAdjustments({ franchiseEarned: 3, balance: 0, replacement: false })).toEqual([
      { amount: 3, note: 'Allineamento GC alla presa della franchigia' },
    ])
  })

  it('subentro: allineamento piu bonus +5', () => {
    const plan = planClaimAdjustments({ franchiseEarned: 3, balance: 0, replacement: true })
    expect(plan).toHaveLength(2)
    expect(plan[0].amount).toBe(3)
    expect(plan[1].amount).toBe(REPLACEMENT_BONUS_GC)
    expect(plan.reduce((s, a) => s + a.amount, 0)).toBe(8)
  })

  it('subentro con franchigia a zero GC: solo bonus', () => {
    const plan = planClaimAdjustments({ franchiseEarned: 0, balance: 0, replacement: true })
    expect(plan).toHaveLength(1)
    expect(plan[0].amount).toBe(REPLACEMENT_BONUS_GC)
    expect(plan[0].note).toContain('subentro')
  })

  it('nessun aggiustamento se tutto gia allineato e non e un subentro', () => {
    expect(planClaimAdjustments({ franchiseEarned: 2, balance: 2, replacement: false })).toEqual([])
  })

  it('ogni nota e non vuota (richiesto dal ledger)', () => {
    const plan = planClaimAdjustments({ franchiseEarned: 5, balance: 1, replacement: true })
    for (const a of plan) expect(a.note.trim().length).toBeGreaterThan(0)
  })
})

describe('isBanned', () => {
  const now = Date.parse('2026-12-19T12:00:00Z')

  it('false se non c e ban', () => {
    expect(isBanned(null, now)).toBe(false)
    expect(isBanned(undefined, now)).toBe(false)
  })

  it('true se il ban e nel futuro', () => {
    expect(isBanned('2100-01-01T00:00:00Z', now)).toBe(true)
  })

  it('false se il ban e scaduto o non valido', () => {
    expect(isBanned('2020-01-01T00:00:00Z', now)).toBe(false)
    expect(isBanned('boh', now)).toBe(false)
  })
})

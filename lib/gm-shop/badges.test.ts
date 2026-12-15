import { describe, expect, it } from 'vitest'
import { BADGES, checkDeclaredAttributes, evaluateBadgePurchase, findBadge, maxTierForHeight, requirementsForTier } from './badges'

describe('catalogo cartellini 2K27', () => {
  it('contiene i 53 cartellini', () => {
    expect(BADGES).toHaveLength(53)
  })

  it('trova i cartellini senza distinguere maiuscole', () => {
    expect(findBadge('ankle braces')?.name).toBe('Ankle Braces')
    expect(findBadge('Non Esiste')).toBeUndefined()
  })
})

describe('maxTierForHeight', () => {
  const ankle = findBadge('Ankle Braces')!

  it("restituisce il tetto per l'altezza", () => {
    expect(maxTierForHeight(ankle, 69)).toBe('Hall of Fame') // 5'9"
    expect(maxTierForHeight(ankle, 79)).toBe('Gold') // 6'7"
    expect(maxTierForHeight(ankle, 81)).toBe('Silver') // 6'9"
  })

  it('restituisce null se il cartellino non è disponibile', () => {
    expect(maxTierForHeight(ankle, 82)).toBeNull() // 6'10"
  })
})

describe('evaluateBadgePurchase', () => {
  it('sblocca a Bronzo per 10 GC se il giocatore non ha il cartellino', () => {
    expect(evaluateBadgePurchase({ badgeName: 'Ankle Braces', currentTier: null, heightRaw: `6'2"` }))
      .toEqual({ ok: true, fromTier: null, toTier: 'Bronze', cost: 10 })
  })

  it('applica i prezzi dei livelli: 10, 15, 25 GC', () => {
    const run = (currentTier: 'Bronze' | 'Silver' | 'Gold') =>
      evaluateBadgePurchase({ badgeName: 'Ankle Braces', currentTier, heightRaw: `5'10"` })
    expect(run('Bronze')).toMatchObject({ ok: true, toTier: 'Silver', cost: 10 })
    expect(run('Silver')).toMatchObject({ ok: true, toTier: 'Gold', cost: 15 })
    expect(run('Gold')).toMatchObject({ ok: true, toTier: 'Hall of Fame', cost: 25 })
  })

  it('blocca oltre Hall of Fame', () => {
    const r = evaluateBadgePurchase({ badgeName: 'Ankle Braces', currentTier: 'Hall of Fame', heightRaw: `5'10"` })
    expect(r.ok).toBe(false)
  })

  it("blocca se l'altezza non permette il livello di destinazione", () => {
    // Ankle Braces a 6'9" arriva al massimo a Silver
    const r = evaluateBadgePurchase({ badgeName: 'Ankle Braces', currentTier: 'Silver', heightRaw: `6'9"` })
    expect(r).toMatchObject({ ok: false })
    expect((r as { error: string }).error).toContain('Silver')
  })

  it("blocca lo sblocco se il cartellino non è disponibile a quell'altezza", () => {
    const r = evaluateBadgePurchase({ badgeName: 'Ankle Braces', currentTier: null, heightRaw: `7'0"` })
    expect(r.ok).toBe(false)
  })

  it('blocca se manca l\'altezza del giocatore', () => {
    const r = evaluateBadgePurchase({ badgeName: 'Ankle Braces', currentTier: null, heightRaw: undefined })
    expect(r).toMatchObject({ ok: false })
  })

  it('blocca cartellini non presenti in 2K27', () => {
    const r = evaluateBadgePurchase({ badgeName: 'Boxout Beast', currentTier: null, heightRaw: `6'8"` })
    expect(r).toMatchObject({ ok: false })
  })
})

describe('checkDeclaredAttributes', () => {
  const ankle = findBadge('Ankle Braces')! // AND: Perimeter Defense 60, Agility 65 a Bronzo

  it('accetta valori che superano le soglie', () => {
    const r = checkDeclaredAttributes(ankle, 'Bronze', [
      { key: 'perimeterDefense', value: 61 },
      { key: 'agility', value: 70 },
    ])
    expect(r.ok).toBe(true)
  })

  it('con AND rifiuta se manca un attributo', () => {
    const r = checkDeclaredAttributes(ankle, 'Bronze', [{ key: 'perimeterDefense', value: 80 }])
    expect(r.ok).toBe(false)
  })

  it('con AND rifiuta se un attributo è sotto soglia', () => {
    const r = checkDeclaredAttributes(ankle, 'Bronze', [
      { key: 'perimeterDefense', value: 59 },
      { key: 'agility', value: 80 },
    ])
    expect(r.ok).toBe(false)
  })

  it('rifiuta valori fuori range o malformati', () => {
    expect(checkDeclaredAttributes(ankle, 'Bronze', [{ key: 'agility', value: 120 }]).ok).toBe(false)
    expect(checkDeclaredAttributes(ankle, 'Bronze', 'x').ok).toBe(false)
  })

  it('con OR basta un attributo sopra soglia', () => {
    const orBadge = BADGES.find(b => b.logic === 'OR')!
    const first = orBadge.requirements[0]
    const min = first.thresholds.Bronze as number
    const r = checkDeclaredAttributes(orBadge, 'Bronze', [{ key: first.key, value: min }])
    expect(r.ok).toBe(true)
  })
})

describe('requirementsForTier', () => {
  it('restituisce le soglie del livello richiesto', () => {
    const ankle = findBadge('Ankle Braces')!
    expect(requirementsForTier(ankle, 'Silver')).toEqual([
      { attribute: 'Perimeter Defense', key: 'perimeterDefense', min: 86 },
      { attribute: 'Agility', key: 'agility', min: 82 },
    ])
  })
})

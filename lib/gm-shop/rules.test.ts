import { describe, expect, it } from 'vitest'
import { calculateGain, calculateUpgradeCost, GM_SHOP_RULES, PREMIUM_ATTRIBUTE_KEYS } from './rules'

describe('GM_SHOP_RULES', () => {
  it('permette 2 upgrade per giocatore a stagione', () => {
    expect(GM_SHOP_RULES.MAX_UPGRADES_PER_PLAYER_PER_SEASON).toBe(2)
  })
})

describe('calculateGain - attributo normale', () => {
  it('sale di +3 fino a 59', () => {
    expect(calculateGain(0, false)).toBe(3)
    expect(calculateGain(58, false)).toBe(3)
    expect(calculateGain(59, false)).toBe(3)
  })

  it('sale di +2 tra 60 e 74', () => {
    expect(calculateGain(60, false)).toBe(2)
    expect(calculateGain(74, false)).toBe(2)
  })

  it('sale di +1 da 75 in su', () => {
    expect(calculateGain(75, false)).toBe(1)
    expect(calculateGain(84, false)).toBe(1)
    expect(calculateGain(85, false)).toBe(1)
    expect(calculateGain(97, false)).toBe(1)
  })
})

describe('calculateGain - attributo premium', () => {
  it('ha tetto +2 anche sotto il 60', () => {
    expect(calculateGain(0, true)).toBe(2)
    expect(calculateGain(59, true)).toBe(2)
  })

  it('coincide con il normale da 60 in su', () => {
    expect(calculateGain(60, true)).toBe(2)
    expect(calculateGain(74, true)).toBe(2)
    expect(calculateGain(75, true)).toBe(1)
    expect(calculateGain(90, true)).toBe(1)
  })
})

describe('calculateGain - tetto a 99', () => {
  it('non supera mai 99', () => {
    expect(calculateGain(98, false)).toBe(1)
    expect(calculateGain(98, true)).toBe(1)
  })

  it("vale 0 se l'attributo è già a 99", () => {
    expect(calculateGain(99, false)).toBe(0)
    expect(calculateGain(99, true)).toBe(0)
  })
})

describe('PREMIUM_ATTRIBUTE_KEYS', () => {
  it('contiene i 14 attributi premium decisi dagli admin', () => {
    expect(PREMIUM_ATTRIBUTE_KEYS).toHaveLength(14)
    for (const k of ['interiorDefense', 'defensiveRebound', 'offensiveRebound', 'threePointShot', 'steal']) {
      expect(PREMIUM_ATTRIBUTE_KEYS).toContain(k)
    }
  })

  it('non contiene attributi normali come forza o tiro libero', () => {
    expect(PREMIUM_ATTRIBUTE_KEYS).not.toContain('strength')
    expect(PREMIUM_ATTRIBUTE_KEYS).not.toContain('freeThrow')
  })
})

describe('calculateUpgradeCost', () => {
  it('somma la maggiorazione per fascia al costo base', () => {
    expect(calculateUpgradeCost(5, 80, false)).toBe(5)
    expect(calculateUpgradeCost(5, 85, false)).toBe(7)
    expect(calculateUpgradeCost(5, 90, false)).toBe(9)
    expect(calculateUpgradeCost(5, 94, false)).toBe(13)
  })

  it('non applica maggiorazione ai cartellini', () => {
    expect(calculateUpgradeCost(15, 95, true)).toBe(15)
    expect(calculateUpgradeCost(10, null, true)).toBe(10)
  })
})

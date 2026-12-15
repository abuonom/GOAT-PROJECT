import { describe, expect, it } from 'vitest'
import { formatHeight, formatWeight, parseHeightInches, parseWeightLbs, validatePhysical } from './physical'

describe('parseHeightInches', () => {
  it('legge il formato dei dati NBA2K', () => {
    expect(parseHeightInches(`6'11"`)).toBe(83)
    expect(parseHeightInches(`5'9"`)).toBe(69)
    expect(parseHeightInches(`7'4"`)).toBe(88)
  })

  it('accetta anche senza virgolette finali', () => {
    expect(parseHeightInches(`6'6`)).toBe(78)
  })

  it('restituisce null per valori mancanti o malformati', () => {
    expect(parseHeightInches(undefined)).toBeNull()
    expect(parseHeightInches('')).toBeNull()
    expect(parseHeightInches('alto')).toBeNull()
    expect(parseHeightInches(`6'12"`)).toBeNull()
  })
})

describe('formatHeight', () => {
  it("è l'inverso di parseHeightInches", () => {
    expect(formatHeight(83)).toBe(`6'11"`)
    expect(formatHeight(parseHeightInches(`7'0"`)!)).toBe(`7'0"`)
  })
})

describe('parseWeightLbs', () => {
  it('legge il formato dei dati NBA2K', () => {
    expect(parseWeightLbs('240 lbs')).toBe(240)
  })

  it('accetta numeri e stringhe numeriche', () => {
    expect(parseWeightLbs(205)).toBe(205)
    expect(parseWeightLbs('190')).toBe(190)
  })

  it('restituisce null per valori mancanti o malformati', () => {
    expect(parseWeightLbs(undefined)).toBeNull()
    expect(parseWeightLbs('pesante')).toBeNull()
  })
})

describe('formatWeight', () => {
  it('usa lo stesso formato dei dati NBA2K', () => {
    expect(formatWeight(240)).toBe('240 lbs')
  })
})

describe('validatePhysical', () => {
  it('accetta altezza e peso validi e li restituisce nel formato dei dati', () => {
    expect(validatePhysical({ heightInches: 83, weightLbs: 240 })).toEqual({ height: `6'11"`, weight: '240 lbs' })
  })

  it('rifiuta altezza mancante', () => {
    expect(validatePhysical({ heightInches: undefined, weightLbs: 240 })).toEqual({ error: 'Altezza obbligatoria' })
  })

  it('rifiuta peso mancante', () => {
    expect(validatePhysical({ heightInches: 80, weightLbs: undefined })).toEqual({ error: 'Peso obbligatorio' })
  })

  it("rifiuta altezza fuori dai limiti (5'0\" - 7'6\")", () => {
    expect(validatePhysical({ heightInches: 59, weightLbs: 200 })).toHaveProperty('error')
    expect(validatePhysical({ heightInches: 91, weightLbs: 200 })).toHaveProperty('error')
  })

  it('rifiuta peso fuori dai limiti (120 - 400 lbs)', () => {
    expect(validatePhysical({ heightInches: 78, weightLbs: 119 })).toHaveProperty('error')
    expect(validatePhysical({ heightInches: 78, weightLbs: 401 })).toHaveProperty('error')
  })

  it('rifiuta valori non interi', () => {
    expect(validatePhysical({ heightInches: 78.5, weightLbs: 200 })).toHaveProperty('error')
    expect(validatePhysical({ heightInches: 78, weightLbs: 200.5 })).toHaveProperty('error')
  })
})

import { describe, expect, it } from 'vitest'
import {
  addDays,
  buildSavePayload,
  clearAvailability,
  commonWindows,
  dayLabel,
  daysBetween,
  decodeHours,
  emptyAvailability,
  encodeHours,
  fillEvenings,
  formatWindow,
  isValidHoursText,
  isWindowOver,
  lockConfirmedDays,
  normalizeAvailability,
  normalizeConfirmed,
  seriesReport,
  seriesWindow,
  todayInRome,
  toggleHour,
  weightedScore,
} from './availability'
import { HOUR_WEIGHTS } from './config'
import type { Availability, Round, Series } from './types'

const ROUND: Round = { id: 'r1', name: 'Primo turno', kind: 'playoff', sortOrder: 0, durationDays: 2, startDate: '2026-12-14' }
const SERIES: Series = {
  id: 's1', roundId: 'r1', franchiseAId: 'fa', franchiseBId: 'fb', franchiseA: 'Boston Celtics', franchiseB: 'Miami Heat',
  bestOf: 5, played: false, startDate: null,
}

function withHours(days: number, hoursByDay: Record<number, number[]>): Availability {
  return Object.entries(hoursByDay).reduce(
    (avail, [day, hours]) => hours.reduce((acc, hour) => toggleHour(acc, Number(day), hour), avail),
    emptyAvailability(days),
  )
}

describe('HOUR_WEIGHTS', () => {
  it('ha 24 valori: notte 0, giorno 1, sera (dalle 18) 3', () => {
    expect(HOUR_WEIGHTS).toHaveLength(24)
    expect(HOUR_WEIGHTS[0]).toBe(0)
    expect(HOUR_WEIGHTS[7]).toBe(0)
    expect(HOUR_WEIGHTS[8]).toBe(1)
    expect(HOUR_WEIGHTS[17]).toBe(1)
    expect(HOUR_WEIGHTS[18]).toBe(3)
    expect(HOUR_WEIGHTS[23]).toBe(3)
  })
})

describe('weightedScore', () => {
  it('somma i pesi delle ore segnate', () => {
    const avail = withHours(2, { 0: [3, 10, 20], 1: [18, 19] })
    // 0 (notte) + 1 (giorno) + 3 (sera) + 3 + 3
    expect(weightedScore(avail)).toBe(10)
  })

  it('vale 0 senza ore segnate', () => {
    expect(weightedScore(emptyAvailability(3))).toBe(0)
  })
})

describe('commonWindows', () => {
  it('trova una finestra serale in comune', () => {
    const a = withHours(2, { 0: [19, 20, 21] })
    const b = withHours(2, { 0: [20, 21, 22] })
    expect(commonWindows(a, b, 2)).toEqual([{ day: 0, startHour: 20, endHour: 22, weight: 6 }])
  })

  it('ignora le sovrapposizioni notturne (peso 0)', () => {
    const a = withHours(1, { 0: [1, 2, 3] })
    const b = withHours(1, { 0: [1, 2, 3] })
    expect(commonWindows(a, b, 1)).toEqual([])
  })

  it('non ha slot se i due GM non si sovrappongono', () => {
    const a = withHours(1, { 0: [18, 19] })
    const b = withHours(1, { 0: [21, 22] })
    expect(commonWindows(a, b, 1)).toEqual([])
  })

  it('chiude la finestra a fine giornata (ore fino alle 23)', () => {
    const a = withHours(1, { 0: [22, 23] })
    expect(commonWindows(a, a, 1)).toEqual([{ day: 0, startHour: 22, endHour: 24, weight: 6 }])
  })

  it('separa finestre non consecutive e giorni diversi', () => {
    const a = withHours(2, { 0: [9, 10, 20], 1: [20] })
    const windows = commonWindows(a, a, 2)
    expect(windows).toEqual([
      { day: 0, startHour: 9, endHour: 11, weight: 2 },
      { day: 0, startHour: 20, endHour: 21, weight: 3 },
      { day: 1, startHour: 20, endHour: 21, weight: 3 },
    ])
  })
})

describe('seriesReport', () => {
  it('indica il GM più disponibile in base al punteggio pesato, non al numero di ore', () => {
    // A: 3 ore di giorno = 3 punti. B: 2 ore di sera = 6 punti.
    const a = withHours(2, { 0: [9, 10, 11] })
    const b = withHours(2, { 0: [20, 21] })
    const report = seriesReport(SERIES, ROUND, a, b)
    expect(report.scoreA).toBe(3)
    expect(report.scoreB).toBe(6)
    expect(report.mostAvailable).toBe('B')
  })

  it('segnala parità a punteggio uguale', () => {
    const a = withHours(2, { 0: [20] })
    const b = withHours(2, { 1: [20] })
    expect(seriesReport(SERIES, ROUND, a, b).mostAvailable).toBe('tie')
  })

  it('segnala il GM che non ha inserito nessuna ora', () => {
    const a = withHours(2, { 0: [20] })
    const report = seriesReport(SERIES, ROUND, a, undefined)
    expect(report.noInputA).toBe(false)
    expect(report.noInputB).toBe(true)
    expect(report.windows).toEqual([])
    expect(report.mostAvailable).toBe('A')
  })

  it('riporta ore e punteggio degli slot in comune', () => {
    const a = withHours(2, { 0: [18, 19, 20] })
    const b = withHours(2, { 0: [19, 20, 21] })
    const report = seriesReport(SERIES, ROUND, a, b)
    expect(report.commonHours).toBe(2)
    expect(report.commonScore).toBe(6)
  })
})

describe('conferma giornaliera (nessuno vede gli orari dell\'altro prima)', () => {
  // Entrambi liberi la sera di entrambi i giorni
  const both = withHours(2, { 0: [20, 21], 1: [20, 21] })

  it('non rivela nessuno slot finché nessuno ha confermato', () => {
    const report = seriesReport(SERIES, ROUND, both, both)
    expect(report.windows).toHaveLength(2)
    expect(report.revealedWindows).toEqual([])
    expect(report.pendingDays).toBe(2)
  })

  it('non rivela nulla se ha confermato uno solo dei due GM', () => {
    const report = seriesReport(SERIES, ROUND, both, both, [true, true], undefined)
    expect(report.revealedWindows).toEqual([])
    expect(report.confirmedDaysA).toBe(2)
    expect(report.confirmedDaysB).toBe(0)
  })

  it('rivela solo i giorni confermati da entrambi', () => {
    const report = seriesReport(SERIES, ROUND, both, both, [true, true], [true, false])
    expect(report.revealedDays).toEqual([true, false])
    expect(report.revealedWindows).toEqual([{ day: 0, startHour: 20, endHour: 22, weight: 6 }])
    expect(report.pendingDays).toBe(1)
  })

  it('rivela tutto quando entrambi hanno confermato tutti i giorni', () => {
    const report = seriesReport(SERIES, ROUND, both, both, [true, true], [true, true])
    expect(report.revealedWindows).toHaveLength(2)
    expect(report.pendingDays).toBe(0)
  })

  it('lockConfirmedDays ripristina i giorni confermati e lascia liberi gli altri', () => {
    const prev = withHours(2, { 0: [20], 1: [20] })
    const edited = clearAvailability(prev)
    const result = lockConfirmedDays(prev, edited, [true, false])
    expect(result[0][20]).toBe(true)
    expect(result[1][20]).toBe(false)
  })

  it('un giorno confermato non cambia nemmeno con "tutte le sere"', () => {
    const prev = emptyAvailability(2)
    const result = lockConfirmedDays(prev, fillEvenings(prev, null), [true, false])
    expect(result[0].some(Boolean)).toBe(false)
    expect(result[1][20]).toBe(true)
  })

  it('normalizeConfirmed porta le conferme alla lunghezza della finestra', () => {
    expect(normalizeConfirmed(undefined, 3)).toEqual([false, false, false])
    expect(normalizeConfirmed([true], 2)).toEqual([true, false])
  })
})

describe('modifiche immutabili', () => {
  it('toggleHour non modifica l\'originale', () => {
    const original = emptyAvailability(1)
    const next = toggleHour(original, 0, 20)
    expect(original[0][20]).toBe(false)
    expect(next[0][20]).toBe(true)
  })

  it('fillEvenings imposta solo le ore serali e clearAvailability le toglie', () => {
    const filled = fillEvenings(emptyAvailability(2), 0)
    expect(filled[0].filter(Boolean)).toHaveLength(6)
    expect(filled[0][18]).toBe(true)
    expect(filled[0][17]).toBe(false)
    expect(filled[1].some(Boolean)).toBe(false)
    expect(clearAvailability(filled).flat().some(Boolean)).toBe(false)
  })

  it('normalizeAvailability adatta la lunghezza ai giorni del turno', () => {
    const avail = withHours(3, { 2: [20] })
    expect(normalizeAvailability(avail, 2)).toHaveLength(2)
    expect(normalizeAvailability(avail, 4)).toHaveLength(4)
    expect(normalizeAvailability(undefined, 2).flat().some(Boolean)).toBe(false)
  })
})

describe('date', () => {
  it('addDays gestisce il cambio mese e anno', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
  })

  it('dayLabel e formatWindow formattano giorno e orario', () => {
    expect(dayLabel('2026-12-14', 0)).toBe('Lun 14/12')
    expect(dayLabel('2026-12-14', 3)).toBe('Gio 17/12')
    expect(formatWindow('2026-12-14', { day: 1, startHour: 20, endHour: 23, weight: 9 })).toBe('Mar 15/12 20:00-23:00')
  })

  it('isWindowOver è vero dal giorno dopo ultimo giorno della finestra', () => {
    // Finestra di 2 giorni dal 14: giorni 14 e 15, conclusa dal 16.
    expect(isWindowOver('2026-12-14', 2, '2026-12-15')).toBe(false)
    expect(isWindowOver('2026-12-14', 2, '2026-12-16')).toBe(true)
  })

  it('daysBetween conta i giorni di calendario a cavallo di anno', () => {
    expect(daysBetween('2026-12-31', '2027-01-04')).toBe(4)
    expect(daysBetween('2027-01-04', '2026-12-31')).toBe(-4)
  })
})

describe('todayInRome', () => {
  it('usa il giorno di calendario italiano, non quello UTC', () => {
    // 23:30 UTC del 31/12 sono già le 00:30 del 1/1 in Italia (CET, UTC+1).
    expect(todayInRome(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01')
    expect(todayInRome(new Date('2026-12-31T22:30:00Z'))).toBe('2026-12-31')
  })
})

describe('seriesWindow (chi si qualifica può giocare subito)', () => {
  const cupRound = { startDate: '2026-12-31', durationDays: 4 }

  it('senza inizio anticipato dura quanto il turno', () => {
    expect(seriesWindow(cupRound, { startDate: null })).toEqual({ startDate: '2026-12-31', days: 4 })
  })

  it('con inizio anticipato finisce comunque con il turno', () => {
    expect(seriesWindow(cupRound, { startDate: '2027-01-02' })).toEqual({ startDate: '2027-01-02', days: 2 })
  })

  it('dura sempre almeno un giorno', () => {
    expect(seriesWindow(cupRound, { startDate: '2027-02-01' }).days).toBe(1)
  })
})

describe('codifica delle ore', () => {
  it('encodeHours e decodeHours si invertono a vicenda', () => {
    const hours = Array.from({ length: 24 }, (_, h) => h === 9 || h === 21)
    const text = encodeHours(hours)
    expect(text).toHaveLength(24)
    expect(decodeHours(text)).toEqual(hours)
  })

  it('decodeHours tratta un valore mancante come nessuna ora libera', () => {
    expect(decodeHours(undefined).some(Boolean)).toBe(false)
  })

  it('isValidHoursText accetta solo 24 caratteri 0/1', () => {
    expect(isValidHoursText('0'.repeat(24))).toBe(true)
    expect(isValidHoursText('0'.repeat(23))).toBe(false)
    expect(isValidHoursText('2'.repeat(24))).toBe(false)
    expect(isValidHoursText(123)).toBe(false)
  })
})

describe('buildSavePayload', () => {
  it('non rimanda i giorni già confermati e conferma solo quelli richiesti', () => {
    const draft = withHours(3, { 0: [20], 1: [20], 2: [21] })
    const payload = buildSavePayload(draft, [true, false, false], new Set([2]))
    expect(payload.map(p => p.day)).toEqual([1, 2])
    expect(payload.map(p => p.confirm)).toEqual([false, true])
    expect(payload[1].hours[21]).toBe('1')
  })
})

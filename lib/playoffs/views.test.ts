import { describe, expect, it } from 'vitest'
import { encodeHours } from './availability'
import { buildSeriesView, sideOf } from './views'
import type { AvailabilityRow, Round, Series } from './types'

const ROUND: Round = { id: 'r1', name: 'Ottavi', kind: 'cup', sortOrder: 0, startDate: '2026-12-31', durationDays: 2 }
const SERIES: Series = {
  id: 's1', roundId: 'r1', franchiseAId: 'fa', franchiseBId: 'fb', franchiseA: 'Boston Celtics', franchiseB: 'Miami Heat',
  bestOf: 1, played: false, startDate: null,
}

const evening = (...hours: number[]) => encodeHours(Array.from({ length: 24 }, (_, h) => hours.includes(h)))
const row = (side: 'A' | 'B', day: number, hours: string, confirmed: boolean): AvailabilityRow => ({ side, day, hours, confirmed })

describe('buildSeriesView: riservatezza delle ore', () => {
  const rows = [
    row('A', 0, evening(20, 21), true),
    row('B', 0, evening(21, 22), false),
    row('A', 1, evening(20), true),
    row('B', 1, evening(20), true),
  ]

  it('non rivela gli orari in comune di un giorno confermato da un GM solo', () => {
    const view = buildSeriesView({ series: SERIES, round: ROUND, rows, mySide: 'A', today: '2026-12-31' })
    expect(view.revealedDays).toEqual([false, true])
    expect(view.revealedWindows).toEqual([{ day: 1, startHour: 20, endHour: 21, weight: 3 }])
  })

  it('manda al GM solo le sue ore, mai quelle dell\'avversario', () => {
    const asA = buildSeriesView({ series: SERIES, round: ROUND, rows, mySide: 'A', today: '2026-12-31' })
    const asB = buildSeriesView({ series: SERIES, round: ROUND, rows, mySide: 'B', today: '2026-12-31' })
    expect(asA.myHours[0]).toBe(evening(20, 21))
    expect(asB.myHours[0]).toBe(evening(21, 22))
    expect(JSON.stringify(asA)).not.toContain(evening(21, 22))
  })

  it('a un osservatore esterno (admin) non manda nessuna ora', () => {
    const view = buildSeriesView({ series: SERIES, round: ROUND, rows, mySide: null, today: '2026-12-31' })
    expect(view.myHours).toEqual([])
    expect(JSON.stringify(view)).not.toContain(evening(20, 21))
  })

  it('non manda punteggi né esito finché la finestra è aperta', () => {
    const view = buildSeriesView({ series: SERIES, round: ROUND, rows, mySide: 'A', today: '2027-01-01' })
    expect(view.over).toBe(false)
    expect(view.result).toBeNull()
  })

  it('a finestra conclusa manda l\'esito', () => {
    const view = buildSeriesView({ series: SERIES, round: ROUND, rows, mySide: 'A', today: '2027-01-02' })
    expect(view.over).toBe(true)
    expect(view.result?.scoreA).toBe(9)
    expect(view.result?.scoreB).toBe(9)
    expect(view.result?.mostAvailable).toBe('tie')
  })

  it('usa la finestra anticipata della serie', () => {
    const early = { ...SERIES, startDate: '2027-01-01' }
    const view = buildSeriesView({ series: early, round: ROUND, rows: [], mySide: 'A', today: '2027-01-01' })
    expect(view.windowStart).toBe('2027-01-01')
    expect(view.windowDays).toBe(1)
  })
})

describe('sideOf', () => {
  it('riconosce il lato della franchigia', () => {
    expect(sideOf(SERIES, 'fa')).toBe('A')
    expect(sideOf(SERIES, 'fb')).toBe('B')
    expect(sideOf(SERIES, 'zz')).toBeNull()
    expect(sideOf(SERIES, null)).toBeNull()
  })
})

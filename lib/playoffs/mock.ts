import { DEFAULT_ROUNDS } from './config'
import { addDays, availabilityKey, emptyAvailability, fillEvenings, setHours } from './availability'
import type { PlayoffState, Round, Series } from './types'

const MOCK_FIRST_DAY = '2026-12-14'

function buildRounds(): Round[] {
  let start = MOCK_FIRST_DAY
  return DEFAULT_ROUNDS.map((r, index) => {
    const round: Round = { id: `round-${index + 1}`, name: r.name, durationDays: r.durationDays, startDate: start }
    start = addDays(start, r.durationDays)
    return round
  })
}

const MOCK_SERIES: ReadonlyArray<Omit<Series, 'played'> & { played?: boolean }> = [
  { id: 'series-1', roundId: 'round-2', franchiseA: 'Boston Celtics', franchiseB: 'Miami Heat', bestOf: 5 },
  { id: 'series-2', roundId: 'round-2', franchiseA: 'Denver Nuggets', franchiseB: 'Phoenix Suns', bestOf: 5 },
  { id: 'series-3', roundId: 'round-2', franchiseA: 'Los Angeles Lakers', franchiseB: 'Golden State Warriors', bestOf: 5 },
  { id: 'series-4', roundId: 'round-2', franchiseA: 'New York Knicks', franchiseB: 'Milwaukee Bucks', bestOf: 5, played: true },
]

/** Stato iniziale del mock: 4 turni di default, 4 serie nel primo turno e qualche disponibilità di esempio. */
export function createMockState(): PlayoffState {
  const rounds = buildRounds()
  const days = rounds.find(r => r.id === 'round-2')?.durationDays ?? 4
  const empty = emptyAvailability(days)

  return {
    rounds,
    series: MOCK_SERIES.map(s => ({ ...s, played: s.played ?? false })),
    availability: {
      // Boston e Miami: entrambi liberi la sera -> slot in comune
      [availabilityKey('series-1', 'A')]: fillEvenings(empty, null),
      [availabilityKey('series-1', 'B')]: fillEvenings(setHours(empty, 0, true), 1),
      // Denver libero, Phoenix non ha inserito niente -> nessuno slot, Phoenix "senza disponibilità"
      [availabilityKey('series-2', 'A')]: fillEvenings(empty, null),
    },
    confirmed: {
      // Boston ha confermato tutti i giorni, Miami solo i primi due: si vedono gli slot dei giorni 1-2
      [availabilityKey('series-1', 'A')]: [true, true, true, true],
      [availabilityKey('series-1', 'B')]: [true, true, false, false],
      // Denver ha confermato il primo giorno, Phoenix nulla: niente da vedere
      [availabilityKey('series-2', 'A')]: [true, false, false, false],
    },
  }
}

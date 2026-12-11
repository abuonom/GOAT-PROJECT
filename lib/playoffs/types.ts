export type Side = 'A' | 'B'

/** Disponibilità di un GM: availability[giorno][ora] = true se libero. Giorno 0 = primo giorno del turno. */
export type Availability = boolean[][]

export interface Round {
  id: string
  name: string
  durationDays: number
  /** Data di inizio del turno, formato YYYY-MM-DD. */
  startDate: string
}

export interface Series {
  id: string
  roundId: string
  /** Nome franchigia (stesso formato di franchises.name, così funziona TeamLogo). */
  franchiseA: string
  franchiseB: string
  bestOf: number
  played: boolean
}

export interface PlayoffState {
  rounds: Round[]
  series: Series[]
  /** Chiave: availabilityKey(seriesId, side). */
  availability: Record<string, Availability>
  /** Giorni confermati (e quindi bloccati) da ciascun GM: confirmed[availabilityKey][giorno]. */
  confirmed: Record<string, boolean[]>
}

export interface CommonWindow {
  day: number
  startHour: number
  /** Esclusa: una finestra 20-24 copre le ore 20, 21, 22, 23. */
  endHour: number
  /** Somma dei pesi delle ore della finestra. */
  weight: number
}

export interface SeriesReport {
  seriesId: string
  scoreA: number
  scoreB: number
  windows: CommonWindow[]
  commonHours: number
  commonScore: number
  mostAvailable: Side | 'tie'
  /** True se il GM non ha segnato nessuna ora. */
  noInputA: boolean
  noInputB: boolean
  /** Giorni in cui entrambi i GM hanno confermato: solo lì gli orari in comune sono visibili. */
  revealedDays: boolean[]
  /** Finestre in comune ristrette ai giorni rivelati (quelle che un GM può vedere). */
  revealedWindows: CommonWindow[]
  /** Giorni del turno non ancora confermati da entrambi. */
  pendingDays: number
  confirmedDaysA: number
  confirmedDaysB: number
}

export type Side = 'A' | 'B'

/** Disponibilità di un GM: availability[giorno][ora] = true se libero. Giorno 0 = primo giorno della finestra. */
export type Availability = boolean[][]

/** 'playoff' = Play-In e Playoff, 'cup' = Ernesto Cup (fase a eliminazione diretta, partita secca). */
export type RoundKind = 'playoff' | 'cup'

export interface Round {
  id: string
  name: string
  kind: RoundKind
  sortOrder: number
  /** Data di inizio del turno, formato YYYY-MM-DD (giorno di calendario italiano). */
  startDate: string
  durationDays: number
}

export interface Series {
  id: string
  roundId: string
  franchiseAId: string
  franchiseBId: string
  /** Nome franchigia (stesso formato di franchises.name, così funziona TeamLogo). */
  franchiseA: string
  franchiseB: string
  bestOf: number
  played: boolean
  /**
   * Inizio anticipato della finestra di questa serie (YYYY-MM-DD). In Coppa chi si qualifica
   * può già giocare senza attendere la fine del turno precedente. Se null vale l'inizio del turno.
   */
  startDate: string | null
}

export interface CommonWindow {
  day: number
  startHour: number
  /** Esclusa: una finestra 20-24 copre le ore 20, 21, 22, 23. */
  endHour: number
  /** Somma dei pesi delle ore della finestra. */
  weight: number
}

/** Calcolo interno completo: contiene le ore di entrambi i GM, quindi non va mai mandato al browser. */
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
  /** Giorni della finestra non ancora confermati da entrambi. */
  pendingDays: number
  confirmedDaysA: number
  confirmedDaysB: number
}

/** Esito di fine turno: visibile solo a finestra conclusa. */
export interface SeriesResult {
  scoreA: number
  scoreB: number
  windows: CommonWindow[]
  mostAvailable: Side | 'tie'
  noInputA: boolean
  noInputB: boolean
}

/**
 * Ciò che il browser può vedere di una serie. Le ore dell'altro GM non ci sono mai: solo gli orari in comune
 * dei giorni confermati da entrambi e, a finestra conclusa, l'esito.
 */
export interface SeriesView {
  series: Series
  /** Primo giorno della finestra della serie (YYYY-MM-DD) e quanti giorni dura. */
  windowStart: string
  windowDays: number
  over: boolean
  /** Il lato del GM che sta guardando, se è uno dei due; null per chi guarda da fuori (admin). */
  mySide: Side | null
  /** Ore del GM che guarda, una stringa di 24 '0'/'1' per giorno. Vuoto se mySide è null. */
  myHours: string[]
  myConfirmed: boolean[]
  confirmedDaysA: number
  confirmedDaysB: number
  revealedDays: boolean[]
  revealedWindows: CommonWindow[]
  pendingDays: number
  result: SeriesResult | null
}

/** Una riga di series_availability. */
export interface AvailabilityRow {
  side: Side
  day: number
  hours: string
  confirmed: boolean
}

'use client'

import TeamLogo from '@/components/TeamLogo'
import { formatWindow, roundReport } from '@/lib/playoffs/availability'
import { updatePlayoffState } from '@/lib/playoffs/store'
import type { PlayoffState, Round, SeriesReport, Side } from '@/lib/playoffs/types'

interface Props {
  state: PlayoffState
  round: Round
  /** True se il turno è finito (data reale oppure simulazione). */
  over: boolean
}

function markPlayed(seriesId: string) {
  updatePlayoffState(s => ({ ...s, series: s.series.map(x => (x.id === seriesId ? { ...x, played: true } : x)) }))
}

function shownWindows(over: boolean, report: SeriesReport) {
  return over ? report.windows : report.revealedWindows
}

function verdict(mostAvailable: Side | 'tie', nameA: string, nameB: string, noInputA: boolean, noInputB: boolean): string {
  if (noInputA && noInputB) return 'Nessuno dei due GM ha inserito la disponibilità.'
  if (noInputA) return `${nameA} non ha inserito nessuna disponibilità.`
  if (noInputB) return `${nameB} non ha inserito nessuna disponibilità.`
  if (mostAvailable === 'tie') return 'Disponibilità equivalente.'
  return `Più disponibile: ${mostAvailable === 'A' ? nameA : nameB}.`
}

export default function RoundReport({ state, round, over }: Props) {
  const rows = roundReport(state, round.id)
  const playedCount = state.series.filter(s => s.roundId === round.id && s.played).length

  return (
    <div className="space-y-3">
      <div className="rounded-xl px-4 py-3 flex items-center justify-between gap-3"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <div>
          <div className="font-display font-black tracking-wide text-sm" style={{ color: 'var(--text)' }}>{round.name}</div>
          <div className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
            {playedCount} {playedCount === 1 ? 'serie giocata' : 'serie giocate'} · {rows.length} da giocare
          </div>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full"
          style={over
            ? { background: 'rgba(251,146,60,0.12)', color: '#fb923c', border: '1px solid rgba(251,146,60,0.3)' }
            : { background: 'var(--gold-bg)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }}>
          {over ? 'TURNO CONCLUSO' : 'TURNO IN CORSO'}
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl p-6 text-center" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Tutte le serie di questo turno sono state giocate.</p>
        </div>
      ) : (
        rows.map(({ series, report }) => (
          <div key={series.id} className="rounded-xl px-4 py-3 space-y-3"
            style={{ background: 'var(--surface)', border: `1px solid ${shownWindows(over, report).length === 0 ? 'rgba(251,146,60,0.35)' : 'var(--border)'}` }}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <TeamLogo team={series.franchiseA} size={26} />
                <span className="text-xs font-bold" style={{ color: 'var(--text-dim)' }}>vs</span>
                <TeamLogo team={series.franchiseB} size={26} />
                <span className="text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>
                  {series.franchiseA} - {series.franchiseB}
                </span>
              </div>
              <button onClick={() => markPlayed(series.id)}
                className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg shrink-0"
                style={{ background: 'rgba(74,222,128,0.1)', color: '#4ade80', border: '1px solid rgba(74,222,128,0.25)' }}>
                Segna giocata
              </button>
            </div>

            {over ? (
              <>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <ScoreBox label={series.franchiseA} score={report.scoreA} highlight={report.mostAvailable === 'A'} />
                  <ScoreBox label={series.franchiseB} score={report.scoreB} highlight={report.mostAvailable === 'B'} />
                </div>
                <p className="text-xs font-semibold" style={{ color: 'var(--gold)' }}>
                  {verdict(report.mostAvailable, series.franchiseA, series.franchiseB, report.noInputA, report.noInputB)}
                </p>
              </>
            ) : (
              <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
                I punteggi di disponibilità si vedono a turno concluso. Giorni confermati: {series.franchiseA} {report.confirmedDaysA}, {series.franchiseB} {report.confirmedDaysB}.
              </p>
            )}

            {/* A turno concluso il resoconto mostra tutto; prima, solo i giorni confermati da entrambi. */}
            <p className="text-xs" style={{ color: shownWindows(over, report).length === 0 ? '#fb923c' : 'var(--text-sec)' }}>
              {shownWindows(over, report).length === 0
                ? 'Nessuna ora in comune.'
                : `In comune: ${shownWindows(over, report).map(w => formatWindow(round.startDate, w)).join(' · ')}`}
            </p>
          </div>
        ))
      )}
    </div>
  )
}

function ScoreBox({ label, score, highlight }: { label: string; score: number; highlight: boolean }) {
  return (
    <div className="rounded-lg py-2 px-2"
      style={{ background: highlight ? 'var(--gold-bg)' : 'var(--surface2)', border: `1px solid ${highlight ? 'var(--gold-dim)' : 'var(--border)'}` }}>
      <div className="text-[10px] truncate" style={{ color: 'var(--text-dim)' }}>{label}</div>
      <div className="font-display text-2xl font-black leading-none mt-0.5" style={{ color: highlight ? 'var(--gold)' : 'var(--text)' }}>
        {score}
      </div>
    </div>
  )
}

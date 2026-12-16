'use client'

import TeamLogo from '@/components/TeamLogo'
import { formatWindow } from '@/lib/playoffs/availability'
import type { Round, SeriesView, Side } from '@/lib/playoffs/types'

interface Props {
  round: Round
  views: SeriesView[]
}

function verdict(mostAvailable: Side | 'tie', nameA: string, nameB: string, noInputA: boolean, noInputB: boolean): string {
  if (noInputA && noInputB) return 'Nessuno dei due GM ha inserito la disponibilità.'
  if (noInputA) return `${nameA} non ha inserito nessuna disponibilità.`
  if (noInputB) return `${nameB} non ha inserito nessuna disponibilità.`
  if (mostAvailable === 'tie') return 'Disponibilità equivalente.'
  return `Più disponibile: ${mostAvailable === 'A' ? nameA : nameB}.`
}

/**
 * Resoconto di fine turno: solo le serie non ancora giocate la cui finestra è conclusa. Prima di quel momento
 * il server non manda nessun punteggio, quindi non si può risalire alle ore dell'altro GM.
 */
export default function RoundReport({ round, views }: Props) {
  const pending = views
    .filter(v => v.series.roundId === round.id && !v.series.played)
    .sort((x, y) => Number(y.over) - Number(x.over))
  const overRows = pending.filter(v => v.over && v.result)
  const openCount = pending.length - overRows.length

  return (
    <div className="space-y-3">
      <div className="rounded-xl px-4 py-3" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <div className="font-display font-black tracking-wide text-sm" style={{ color: 'var(--text)' }}>{round.name}</div>
        <div className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
          {overRows.length} da giocare a finestra conclusa · {openCount} ancora in corso
        </div>
      </div>

      {overRows.length === 0 ? (
        <div className="rounded-xl p-6 text-center" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
            Nessuna serie da segnalare. Il resoconto compare per le serie non giocate quando la loro finestra è finita.
          </p>
        </div>
      ) : (
        overRows.map(view => {
          const { series, result } = view
          if (!result) return null
          return (
            <div key={series.id} className="rounded-xl px-4 py-3 space-y-3"
              style={{ background: 'var(--surface)', border: `1px solid ${result.windows.length === 0 ? 'rgba(251,146,60,0.35)' : 'var(--border)'}` }}>
              <div className="flex items-center gap-2 min-w-0">
                <TeamLogo team={series.franchiseA} size={26} />
                <span className="text-xs font-bold" style={{ color: 'var(--text-dim)' }}>vs</span>
                <TeamLogo team={series.franchiseB} size={26} />
                <span className="text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>
                  {series.franchiseA} - {series.franchiseB}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-center">
                <ScoreBox label={series.franchiseA} score={result.scoreA} highlight={result.mostAvailable === 'A'} />
                <ScoreBox label={series.franchiseB} score={result.scoreB} highlight={result.mostAvailable === 'B'} />
              </div>
              <p className="text-xs font-semibold" style={{ color: 'var(--gold)' }}>
                {verdict(result.mostAvailable, series.franchiseA, series.franchiseB, result.noInputA, result.noInputB)}
              </p>
              <p className="text-xs" style={{ color: result.windows.length === 0 ? '#fb923c' : 'var(--text-sec)' }}>
                {result.windows.length === 0
                  ? 'Nessuna ora in comune.'
                  : `In comune: ${result.windows.map(w => formatWindow(view.windowStart, w)).join(' · ')}`}
              </p>
            </div>
          )
        })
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

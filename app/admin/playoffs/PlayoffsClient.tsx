'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import BracketEditor from '@/components/playoffs/BracketEditor'
import RoundReport from '@/components/playoffs/RoundReport'
import SeriesPanel from '@/components/playoffs/SeriesPanel'
import TeamLogo from '@/components/TeamLogo'
import { isRoundOver } from '@/lib/playoffs/availability'
import { resetPlayoffState, usePlayoffState } from '@/lib/playoffs/store'
import type { Side } from '@/lib/playoffs/types'

type View = 'bracket' | 'availability' | 'report'

const VIEWS: ReadonlyArray<readonly [View, string]> = [
  ['bracket', 'BRACKET'],
  ['availability', 'DISPONIBILITÀ'],
  ['report', 'RESOCONTO'],
]

const todayIso = () => new Date().toISOString().slice(0, 10)

export default function PlayoffsClient() {
  const router = useRouter()
  const state = usePlayoffState()

  const [view, setView] = useState<View>('bracket')
  const [roundId, setRoundId] = useState<string | null>(null)
  const [seriesId, setSeriesId] = useState<string | null>(null)
  const [side, setSide] = useState<Side>('A')
  const [simulateOver, setSimulateOver] = useState(false)

  const round = state.rounds.find(r => r.id === roundId) ?? state.rounds[0] ?? null
  const roundSeries = round ? state.series.filter(s => s.roundId === round.id) : []
  const series = roundSeries.find(s => s.id === seriesId) ?? roundSeries[0] ?? null

  function openSeries(nextRoundId: string, nextSeriesId: string) {
    setRoundId(nextRoundId)
    setSeriesId(nextSeriesId)
    setSide('A')
    setView('availability')
  }

  function changeRound(id: string) {
    setRoundId(id)
    setSeriesId(null)
    setSimulateOver(false)
  }

  function resetMock() {
    if (!window.confirm('Ripristinare i dati mock iniziali? Le modifiche fatte su questo browser andranno perse.')) return
    resetPlayoffState()
    setRoundId(null)
    setSeriesId(null)
    setSimulateOver(false)
  }

  const over = round ? simulateOver || isRoundOver(round, todayIso()) : false

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <header className="sticky top-0 z-40" style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button onClick={() => router.push('/dashboard')} className="text-xs font-semibold" style={{ color: 'var(--text-sec)' }}>
            ← Dashboard
          </button>
          <span className="font-display text-lg font-black tracking-wider" style={{ color: 'var(--gold)' }}>
            PLAYOFF · DISPONIBILITÀ
          </span>
          <button onClick={resetMock}
            className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"
            style={{ background: 'rgba(239,68,68,0.08)', color: '#f87171', border: '1px solid rgba(239,68,68,0.2)' }}>
            Ripristina
          </button>
        </div>
        <nav className="max-w-3xl mx-auto flex" aria-label="Sezioni">
          {VIEWS.map(([id, label]) => (
            <button key={id} onClick={() => setView(id)}
              aria-current={view === id ? 'page' : undefined}
              className="flex-1 py-2.5 text-xs font-black tracking-widest font-display"
              style={{
                color: view === id ? 'var(--gold)' : 'var(--text-dim)',
                borderBottom: `2px solid ${view === id ? 'var(--gold)' : 'transparent'}`,
              }}>
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-5 space-y-5">
        <div className="rounded-xl px-4 py-2.5 text-xs"
          style={{ background: 'rgba(251,146,60,0.06)', border: '1px solid rgba(251,146,60,0.3)', color: '#fb923c' }}>
          <strong>MOCK</strong> · dati di prova salvati solo su questo browser. Nessun GM vede nulla e nessun avviso viene inviato.
        </div>

        {view !== 'bracket' && state.rounds.length > 0 && round && (
          <div className="flex flex-wrap gap-2">
            {state.rounds.map(r => (
              <button key={r.id} onClick={() => changeRound(r.id)}
                aria-pressed={r.id === round.id}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg"
                style={r.id === round.id
                  ? { background: 'var(--gold-bg)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }
                  : { background: 'transparent', color: 'var(--text-sec)', border: '1px solid var(--border)' }}>
                {r.name} · {r.durationDays}g
              </button>
            ))}
          </div>
        )}

        {view === 'bracket' && <BracketEditor state={state} onOpenSeries={openSeries} />}

        {view === 'availability' && (
          !round || !series ? (
            <Empty text="Aggiungi almeno un turno e una serie dalla scheda Bracket." />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {roundSeries.map(s => (
                  <button key={s.id} onClick={() => { setSeriesId(s.id); setSide('A') }}
                    aria-pressed={s.id === series.id}
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5"
                    style={s.id === series.id
                      ? { background: 'var(--gold-bg)', border: '1px solid var(--gold-dim)' }
                      : { background: 'var(--surface)', border: '1px solid var(--border)' }}>
                    <TeamLogo team={s.franchiseA} size={18} />
                    <span className="text-[10px] font-bold" style={{ color: 'var(--text-dim)' }}>vs</span>
                    <TeamLogo team={s.franchiseB} size={18} />
                  </button>
                ))}
              </div>
              <SeriesPanel state={state} round={round} series={series} side={side} onSideChange={setSide} />
            </div>
          )
        )}

        {view === 'report' && (
          !round ? (
            <Empty text="Nessun turno da mostrare." />
          ) : (
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-sec)' }}>
                <input type="checkbox" checked={simulateOver} onChange={e => setSimulateOver(e.target.checked)} />
                Simula fine turno (per provare il resoconto)
              </label>
              <RoundReport state={state} round={round} over={over} />
            </div>
          )
        )}
      </main>
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-xl p-6 text-center" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
      <p className="text-sm" style={{ color: 'var(--text-dim)' }}>{text}</p>
    </div>
  )
}

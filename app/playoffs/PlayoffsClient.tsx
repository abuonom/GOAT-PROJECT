'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import BracketEditor from '@/components/playoffs/BracketEditor'
import RoundReport from '@/components/playoffs/RoundReport'
import SeriesPanel from '@/components/playoffs/SeriesPanel'
import TeamLogo from '@/components/TeamLogo'
import { dayLabel } from '@/lib/playoffs/availability'
import type { Round, SeriesView } from '@/lib/playoffs/types'

interface Snapshot {
  rounds: Round[]
  views: SeriesView[]
  myFranchiseId: string | null
  isAdmin: boolean
  today: string
  franchises: { id: string; name: string }[]
}

type View = 'mine' | 'bracket' | 'report'

const POLL_MS = 60_000

export default function PlayoffsClient({ isAdmin }: { isAdmin: boolean }) {
  const router = useRouter()
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [view, setView] = useState<View>('mine')
  const [seriesId, setSeriesId] = useState<string | null>(null)
  const [roundId, setRoundId] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/playoffs', { cache: 'no-store' })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        setLoadError(json.error ?? 'Impossibile caricare i dati')
        return
      }
      setSnapshot(await res.json())
      setLoadError(null)
    } catch {
      setLoadError('Connessione assente')
    }
  }, [])

  useEffect(() => {
    // Il caricamento iniziale è asincrono: setState avviene dopo la fetch, non nel corpo dell'effetto.
    const first = setTimeout(refresh, 0)
    const poll = setInterval(refresh, POLL_MS)
    return () => { clearTimeout(first); clearInterval(poll) }
  }, [refresh])

  const views = snapshot?.views ?? []
  const rounds = snapshot?.rounds ?? []
  // L'admin guarda tutte le serie (Dettaglio dal Bracket); il GM riceve dal server solo le sue.
  const selected = views.find(v => v.series.id === seriesId) ?? views.find(v => v.mySide !== null) ?? views[0] ?? null
  const report = rounds.find(r => r.id === roundId) ?? rounds[0] ?? null

  const tabs: ReadonlyArray<readonly [View, string]> = [
    ['mine', isAdmin ? 'DISPONIBILITÀ' : 'LE MIE PARTITE'],
    ...(isAdmin ? [['bracket', 'BRACKET'] as const] : []),
    ['report', 'RESOCONTO'],
  ]

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <header className="sticky top-0 z-40" style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button onClick={() => router.push('/dashboard')} className="text-xs font-semibold" style={{ color: 'var(--text-sec)' }}>
            ← Dashboard
          </button>
          <span className="font-display text-lg font-black tracking-wider" style={{ color: 'var(--gold)' }}>
            PLAYOFF E COPPA
          </span>
          <span className="w-16" />
        </div>
        <nav className="max-w-3xl mx-auto flex" aria-label="Sezioni">
          {tabs.map(([id, label]) => (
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
        {loadError && (
          <p role="alert" className="text-xs rounded-lg px-3 py-2"
            style={{ background: 'rgba(239,68,68,0.08)', color: '#f87171', border: '1px solid rgba(239,68,68,0.2)' }}>
            {loadError}
          </p>
        )}

        {!snapshot && !loadError && <Empty text="Caricamento…" />}

        {snapshot && view === 'mine' && (
          !selected ? (
            <Empty text={isAdmin
              ? 'Nessuna serie nel tabellone. Aggiungile dalla scheda Bracket.'
              : 'Non hai ancora nessuna partita di Coppa o Playoff. Quando l\'admin ti inserisce nel tabellone la trovi qui.'} />
          ) : (
            <div className="space-y-4">
              <SeriesPicker views={views} rounds={rounds} selectedId={selected.series.id} onSelect={setSeriesId} />
              <SeriesBlock key={selected.series.id} view={selected} rounds={rounds} onChanged={refresh} />
            </div>
          )
        )}

        {snapshot && view === 'bracket' && isAdmin && (
          <BracketEditor rounds={rounds} views={views} franchises={snapshot.franchises} today={snapshot.today}
            onOpenSeries={(_round, id) => { setSeriesId(id); setView('mine') }}
            onChanged={refresh} />
        )}

        {snapshot && view === 'report' && (
          !report ? (
            <Empty text="Nessun turno da mostrare." />
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {rounds.map(r => (
                  <button key={r.id} onClick={() => setRoundId(r.id)} aria-pressed={r.id === report.id}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg"
                    style={r.id === report.id
                      ? { background: 'var(--gold-bg)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }
                      : { background: 'transparent', color: 'var(--text-sec)', border: '1px solid var(--border)' }}>
                    {r.name}
                  </button>
                ))}
              </div>
              <RoundReport round={report} views={views} />
            </div>
          )
        )}
      </main>
    </div>
  )
}

function SeriesPicker({ views, rounds, selectedId, onSelect }: {
  views: SeriesView[]
  rounds: Round[]
  selectedId: string
  onSelect: (id: string) => void
}) {
  const roundName = (id: string) => rounds.find(r => r.id === id)?.name ?? ''
  return (
    <div className="flex flex-wrap gap-2">
      {views.map(v => (
        <button key={v.series.id} onClick={() => onSelect(v.series.id)} aria-pressed={v.series.id === selectedId}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5"
          style={v.series.id === selectedId
            ? { background: 'var(--gold-bg)', border: '1px solid var(--gold-dim)' }
            : { background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <TeamLogo team={v.series.franchiseA} size={18} />
          <span className="text-[10px] font-bold" style={{ color: 'var(--text-dim)' }}>vs</span>
          <TeamLogo team={v.series.franchiseB} size={18} />
          <span className="text-[10px] font-semibold" style={{ color: 'var(--text-sec)' }}>{roundName(v.series.roundId)}</span>
        </button>
      ))}
    </div>
  )
}

function SeriesBlock({ view, rounds, onChanged }: { view: SeriesView; rounds: Round[]; onChanged: () => Promise<void> }) {
  const round = rounds.find(r => r.id === view.series.roundId)
  return (
    <div className="space-y-3">
      <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
        {round?.name} · da {dayLabel(view.windowStart, 0)} a {dayLabel(view.windowStart, view.windowDays - 1)} ({view.windowDays} {view.windowDays === 1 ? 'giorno' : 'giorni'})
      </p>
      <SeriesPanel view={view} onChanged={onChanged} />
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

'use client'

import { useState } from 'react'
import TeamLogo from '@/components/TeamLogo'
import NumberField from './NumberField'
import { addDays } from '@/lib/playoffs/availability'
import { MAX_BEST_OF, MAX_ROUND_DAYS, MIN_BEST_OF, MIN_ROUND_DAYS } from '@/lib/playoffs/config'
import type { Round, SeriesView } from '@/lib/playoffs/types'

interface Franchise {
  id: string
  name: string
}

interface Props {
  rounds: Round[]
  views: SeriesView[]
  franchises: Franchise[]
  today: string
  onOpenSeries: (roundId: string, seriesId: string) => void
  onChanged: () => Promise<void> | void
}

const FIELD_STYLE: React.CSSProperties = {
  background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border2)',
}
const DANGER_STYLE: React.CSSProperties = {
  background: 'rgba(239,68,68,0.08)', color: '#f87171', border: '1px solid rgba(239,68,68,0.2)',
}

async function adminCall(body: Record<string, unknown>): Promise<string | null> {
  try {
    const res = await fetch('/api/admin/playoffs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok) return null
    const json = await res.json().catch(() => ({}))
    return json.error ?? 'Operazione non riuscita'
  } catch {
    return 'Connessione assente: riprova'
  }
}

export default function BracketEditor({ rounds, views, franchises, today, onOpenSeries, onChanged }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(body: Record<string, unknown>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return
    setBusy(true)
    setError(null)
    const failure = await adminCall(body)
    if (failure) setError(failure)
    await onChanged()
    setBusy(false)
  }

  const addRound = () => {
    const last = rounds[rounds.length - 1]
    const startDate = last ? addDays(last.startDate, last.durationDays) : today
    return run({ action: 'add-round', name: 'Nuovo turno', kind: last?.kind ?? 'playoff', startDate, durationDays: 3 })
  }

  const addSeries = (round: Round) => run({
    action: 'add-series',
    roundId: round.id,
    franchiseAId: franchises[0]?.id,
    franchiseBId: franchises[1]?.id,
    bestOf: round.kind === 'cup' ? 1 : 5,
  })

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="text-xs rounded-lg px-3 py-2" style={DANGER_STYLE}>{error}</p>
      )}

      {rounds.length === 0 && (
        <div className="rounded-xl p-5 space-y-3" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <p className="text-sm" style={{ color: 'var(--text-sec)' }}>
            Nessun turno in questa stagione. Carica il calendario della 3ª stagione (Coppa dal 31/12, Play-In l&apos;11/01,
            Playoff dal 13/01) e poi ritocca le date se serve.
          </p>
          <button onClick={() => run({ action: 'load-calendar' })} disabled={busy}
            className="text-sm font-black tracking-wide px-4 py-2.5 rounded-xl font-display disabled:opacity-40"
            style={{ background: 'var(--gold)', color: '#000' }}>
            CARICA CALENDARIO 3ª STAGIONE
          </button>
        </div>
      )}

      {rounds.map(round => {
        const roundViews = views.filter(v => v.series.roundId === round.id)
        const locked = roundViews.some(v => v.confirmedDaysA + v.confirmedDaysB > 0)
        return (
          <section key={round.id} className="rounded-xl p-4 space-y-3"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_6rem_9rem_auto] sm:items-end">
              <label className="col-span-2 sm:col-span-1 text-[10px] font-bold tracking-widest" style={{ color: 'var(--text-dim)' }}>
                {round.kind === 'cup' ? 'TURNO · COPPA' : 'TURNO · PLAYOFF'}
                <input defaultValue={round.name} maxLength={60}
                  onBlur={e => e.target.value.trim() && e.target.value.trim() !== round.name
                    && run({ action: 'update-round', id: round.id, name: e.target.value.trim() })}
                  className="mt-1 w-full rounded-lg px-3 py-2 text-sm font-semibold" style={FIELD_STYLE} />
              </label>
              <label className="text-[10px] font-bold tracking-widest" style={{ color: 'var(--text-dim)' }}>
                GIORNI
                <NumberField value={round.durationDays} min={MIN_ROUND_DAYS} max={MAX_ROUND_DAYS} disabled={locked}
                  onCommit={durationDays => run({ action: 'update-round', id: round.id, durationDays })}
                  className="mt-1 w-full rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50" style={FIELD_STYLE} />
              </label>
              <label className="text-[10px] font-bold tracking-widest" style={{ color: 'var(--text-dim)' }}>
                INIZIO
                <input type="date" value={round.startDate} disabled={locked}
                  onChange={e => e.target.value && run({ action: 'update-round', id: round.id, startDate: e.target.value })}
                  className="mt-1 w-full rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50" style={FIELD_STYLE} />
              </label>
              <button disabled={busy}
                onClick={() => run({ action: 'delete-round', id: round.id }, `Eliminare "${round.name}" con tutte le sue serie e le disponibilità inserite?`)}
                className="col-span-2 sm:col-span-1 text-[11px] font-semibold px-2.5 py-2 rounded-lg disabled:opacity-40" style={DANGER_STYLE}>
                Elimina turno
              </button>
            </div>
            {locked && (
              <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                Ci sono già disponibilità inserite: data e durata del turno sono bloccate.
              </p>
            )}

            <div className="space-y-2">
              {roundViews.length === 0 && (
                <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Nessuna serie in questo turno.</p>
              )}
              {roundViews.map(view => (
                <SeriesRow key={view.series.id} view={view} round={round} franchises={franchises} busy={busy}
                  onRun={run} onOpen={() => onOpenSeries(round.id, view.series.id)} />
              ))}
              <button onClick={() => addSeries(round)} disabled={busy || franchises.length < 2}
                className="text-xs font-semibold px-3 py-2 rounded-lg disabled:opacity-40"
                style={{ background: 'transparent', color: 'var(--text-sec)', border: '1px dashed var(--border2)' }}>
                + Aggiungi {round.kind === 'cup' ? 'partita' : 'serie'}
              </button>
            </div>
          </section>
        )
      })}

      {rounds.length > 0 && (
        <button onClick={addRound} disabled={busy}
          className="w-full text-sm font-semibold px-3 py-3 rounded-xl disabled:opacity-40"
          style={{ background: 'var(--gold-bg)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }}>
          + Aggiungi turno
        </button>
      )}
    </div>
  )
}

interface RowProps {
  view: SeriesView
  round: Round
  franchises: Franchise[]
  busy: boolean
  onRun: (body: Record<string, unknown>, confirmText?: string) => Promise<void>
  onOpen: () => void
}

function SeriesRow({ view, round, franchises, busy, onRun, onOpen }: RowProps) {
  const { series } = view
  const locked = view.confirmedDaysA + view.confirmedDaysB > 0
  const roundEnd = addDays(round.startDate, round.durationDays - 1)

  return (
    <div className="rounded-lg p-3 space-y-2"
      style={{ background: 'var(--surface2)', border: '1px solid var(--border)', opacity: series.played ? 0.65 : 1 }}>
      <div className="flex items-center gap-2">
        <TeamLogo team={series.franchiseA} size={24} />
        <TeamSelect value={series.franchiseAId} franchises={franchises} disabled={locked || busy}
          onChange={id => onRun({ action: 'update-series', id: series.id, franchiseAId: id })} />
        <span className="text-xs font-bold" style={{ color: 'var(--text-dim)' }}>vs</span>
        <TeamSelect value={series.franchiseBId} franchises={franchises} disabled={locked || busy}
          onChange={id => onRun({ action: 'update-series', id: series.id, franchiseBId: id })} />
        <TeamLogo team={series.franchiseB} size={24} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--text-sec)' }}>
          Al meglio di
          <NumberField value={series.bestOf} min={MIN_BEST_OF} max={MAX_BEST_OF}
            onCommit={bestOf => onRun({ action: 'update-series', id: series.id, bestOf })}
            ariaLabel="Al meglio di"
            className="w-14 rounded px-2 py-1 text-sm text-center" style={FIELD_STYLE} />
        </label>
        <label className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--text-sec)' }}
          title="Chi si qualifica può già giocare senza aspettare la fine del turno precedente">
          Può giocare da
          <input type="date" value={series.startDate ?? ''} min={round.startDate} max={roundEnd} disabled={locked || busy}
            onChange={e => onRun({ action: 'update-series', id: series.id, startDate: e.target.value || null })}
            className="rounded px-2 py-1 text-sm disabled:opacity-50" style={FIELD_STYLE} />
        </label>
        <label className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--text-sec)' }}>
          <input type="checkbox" checked={series.played} disabled={busy}
            onChange={e => onRun({ action: 'update-series', id: series.id, played: e.target.checked })} />
          Già giocata
        </label>
        <span className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
          conferme {series.franchiseA.split(' ').pop()} {view.confirmedDaysA}/{view.windowDays} · {series.franchiseB.split(' ').pop()} {view.confirmedDaysB}/{view.windowDays}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={onOpen}
            className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"
            style={{ background: 'var(--gold-bg)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }}>
            Dettaglio →
          </button>
          <button disabled={busy}
            onClick={() => onRun({ action: 'delete-series', id: series.id },
              locked ? 'Questa serie ha disponibilità già confermate: eliminarla le cancella per sempre. Procedere?' : undefined)}
            className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg disabled:opacity-40" style={DANGER_STYLE}>
            Elimina
          </button>
        </div>
      </div>
    </div>
  )
}

function TeamSelect({ value, franchises, disabled, onChange }: {
  value: string
  franchises: Franchise[]
  disabled: boolean
  onChange: (id: string) => void
}) {
  return (
    <select value={value} disabled={disabled} onChange={e => onChange(e.target.value)}
      className="min-w-0 flex-1 rounded-lg px-2 py-2 text-sm font-semibold disabled:opacity-50" style={FIELD_STYLE}>
      {franchises.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
    </select>
  )
}

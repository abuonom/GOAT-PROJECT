'use client'

import TeamLogo from '@/components/TeamLogo'
import { addDays } from '@/lib/playoffs/availability'
import { MAX_ROUND_DAYS, MIN_ROUND_DAYS } from '@/lib/playoffs/config'
import { updatePlayoffState } from '@/lib/playoffs/store'
import { TEAM_NAMES } from '@/lib/nba/teamLogos'
import type { PlayoffState, Round, Series } from '@/lib/playoffs/types'

interface Props {
  state: PlayoffState
  onOpenSeries: (roundId: string, seriesId: string) => void
}

const FIELD_STYLE: React.CSSProperties = {
  background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border2)',
}

function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`
}

function clampDays(value: number): number {
  if (!Number.isFinite(value)) return MIN_ROUND_DAYS
  return Math.min(MAX_ROUND_DAYS, Math.max(MIN_ROUND_DAYS, Math.round(value)))
}

function patchRound(id: string, patch: Partial<Round>) {
  updatePlayoffState(s => ({ ...s, rounds: s.rounds.map(r => (r.id === id ? { ...r, ...patch } : r)) }))
}

function patchSeries(id: string, patch: Partial<Series>) {
  updatePlayoffState(s => ({ ...s, series: s.series.map(x => (x.id === id ? { ...x, ...patch } : x)) }))
}

function addRound() {
  updatePlayoffState(s => {
    const last = s.rounds[s.rounds.length - 1]
    const startDate = last ? addDays(last.startDate, last.durationDays) : new Date().toISOString().slice(0, 10)
    return { ...s, rounds: [...s.rounds, { id: newId('round'), name: 'Nuovo turno', durationDays: 3, startDate }] }
  })
}

function removeRound(id: string) {
  updatePlayoffState(s => {
    const removedSeries = new Set(s.series.filter(x => x.roundId === id).map(x => x.id))
    const availability = Object.fromEntries(
      Object.entries(s.availability).filter(([key]) => !removedSeries.has(key.split(':')[0])),
    )
    return {
      rounds: s.rounds.filter(r => r.id !== id),
      series: s.series.filter(x => x.roundId !== id),
      availability,
    }
  })
}

function addSeries(roundId: string) {
  updatePlayoffState(s => ({
    ...s,
    series: [...s.series, {
      id: newId('series'), roundId, franchiseA: TEAM_NAMES[0], franchiseB: TEAM_NAMES[1], bestOf: 5, played: false,
    }],
  }))
}

function removeSeries(id: string) {
  updatePlayoffState(s => ({
    ...s,
    series: s.series.filter(x => x.id !== id),
    availability: Object.fromEntries(Object.entries(s.availability).filter(([key]) => key.split(':')[0] !== id)),
  }))
}

export default function BracketEditor({ state, onOpenSeries }: Props) {
  return (
    <div className="space-y-4">
      {state.rounds.map(round => {
        const roundSeries = state.series.filter(x => x.roundId === round.id)
        return (
          <section key={round.id} className="rounded-xl p-4 space-y-3"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_6rem_9rem_auto] sm:items-end">
              <label className="col-span-2 sm:col-span-1 text-[10px] font-bold tracking-widest" style={{ color: 'var(--text-dim)' }}>
                TURNO
                <input value={round.name} onChange={e => patchRound(round.id, { name: e.target.value })}
                  className="mt-1 w-full rounded-lg px-3 py-2 text-sm font-semibold" style={FIELD_STYLE} />
              </label>
              <label className="text-[10px] font-bold tracking-widest" style={{ color: 'var(--text-dim)' }}>
                GIORNI
                <input type="number" min={MIN_ROUND_DAYS} max={MAX_ROUND_DAYS} value={round.durationDays}
                  onChange={e => patchRound(round.id, { durationDays: clampDays(Number(e.target.value)) })}
                  className="mt-1 w-full rounded-lg px-3 py-2 text-sm font-semibold" style={FIELD_STYLE} />
              </label>
              <label className="text-[10px] font-bold tracking-widest" style={{ color: 'var(--text-dim)' }}>
                INIZIO
                <input type="date" value={round.startDate}
                  onChange={e => e.target.value && patchRound(round.id, { startDate: e.target.value })}
                  className="mt-1 w-full rounded-lg px-3 py-2 text-sm font-semibold" style={FIELD_STYLE} />
              </label>
              <button onClick={() => removeRound(round.id)}
                className="col-span-2 sm:col-span-1 text-[11px] font-semibold px-2.5 py-2 rounded-lg"
                style={{ background: 'rgba(239,68,68,0.08)', color: '#f87171', border: '1px solid rgba(239,68,68,0.2)' }}>
                Elimina turno
              </button>
            </div>

            <div className="space-y-2">
              {roundSeries.length === 0 && (
                <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Nessuna serie in questo turno.</p>
              )}
              {roundSeries.map(series => (
                <div key={series.id} className="rounded-lg p-3 space-y-2"
                  style={{ background: 'var(--surface2)', border: '1px solid var(--border)', opacity: series.played ? 0.65 : 1 }}>
                  <div className="flex items-center gap-2">
                    <TeamLogo team={series.franchiseA} size={24} />
                    <TeamSelect value={series.franchiseA} onChange={v => patchSeries(series.id, { franchiseA: v })} />
                    <span className="text-xs font-bold" style={{ color: 'var(--text-dim)' }}>vs</span>
                    <TeamSelect value={series.franchiseB} onChange={v => patchSeries(series.id, { franchiseB: v })} />
                    <TeamLogo team={series.franchiseB} size={24} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--text-sec)' }}>
                      Al meglio di
                      <input type="number" min={1} max={9} step={2} value={series.bestOf}
                        onChange={e => patchSeries(series.id, { bestOf: Math.max(1, Math.round(Number(e.target.value)) || 1) })}
                        className="w-14 rounded px-2 py-1 text-sm text-center" style={FIELD_STYLE} />
                    </label>
                    <label className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--text-sec)' }}>
                      <input type="checkbox" checked={series.played} onChange={e => patchSeries(series.id, { played: e.target.checked })} />
                      Già giocata
                    </label>
                    <div className="ml-auto flex items-center gap-2">
                      <button onClick={() => onOpenSeries(round.id, series.id)}
                        className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"
                        style={{ background: 'var(--gold-bg)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }}>
                        Disponibilità →
                      </button>
                      <button onClick={() => removeSeries(series.id)}
                        className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg"
                        style={{ background: 'rgba(239,68,68,0.08)', color: '#f87171', border: '1px solid rgba(239,68,68,0.2)' }}>
                        Elimina
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              <button onClick={() => addSeries(round.id)}
                className="text-xs font-semibold px-3 py-2 rounded-lg"
                style={{ background: 'transparent', color: 'var(--text-sec)', border: '1px dashed var(--border2)' }}>
                + Aggiungi serie
              </button>
            </div>
          </section>
        )
      })}

      <button onClick={addRound}
        className="w-full text-sm font-semibold px-3 py-3 rounded-xl"
        style={{ background: 'var(--gold-bg)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }}>
        + Aggiungi turno
      </button>
    </div>
  )
}

function TeamSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)}
      className="min-w-0 flex-1 rounded-lg px-2 py-2 text-sm font-semibold" style={FIELD_STYLE}>
      {TEAM_NAMES.map(name => <option key={name} value={name}>{name}</option>)}
    </select>
  )
}

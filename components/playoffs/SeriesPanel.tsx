'use client'

import TeamLogo from '@/components/TeamLogo'
import AvailabilityGrid from './AvailabilityGrid'
import NotificationPreview from './NotificationPreview'
import {
  availabilityKey,
  clearAvailability,
  fillEvenings,
  formatWindow,
  normalizeAvailability,
  seriesReport,
  toggleHour,
} from '@/lib/playoffs/availability'
import { updatePlayoffState } from '@/lib/playoffs/store'
import type { Availability, PlayoffState, Round, Series, Side } from '@/lib/playoffs/types'

interface Props {
  state: PlayoffState
  round: Round
  series: Series
  side: Side
  onSideChange: (side: Side) => void
}

function saveAvailability(seriesId: string, side: Side, days: number, change: (current: Availability) => Availability) {
  updatePlayoffState(s => {
    const key = availabilityKey(seriesId, side)
    return { ...s, availability: { ...s.availability, [key]: change(normalizeAvailability(s.availability[key], days)) } }
  })
}

export default function SeriesPanel({ state, round, series, side, onSideChange }: Props) {
  const days = round.durationDays
  const key = availabilityKey(series.id, side)
  const availability = normalizeAvailability(state.availability[key], days)
  const report = seriesReport(
    series,
    round,
    state.availability[availabilityKey(series.id, 'A')],
    state.availability[availabilityKey(series.id, 'B')],
  )

  const update = (change: (current: Availability) => Availability) => saveAvailability(series.id, side, days, change)

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
          Simulazione admin: scegli di quale GM stai compilando la disponibilità.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(['A', 'B'] as const).map(s => {
            const team = s === 'A' ? series.franchiseA : series.franchiseB
            const active = s === side
            return (
              <button key={s} onClick={() => onSideChange(s)}
                aria-pressed={active}
                className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-left"
                style={active
                  ? { background: 'var(--gold-bg)', border: '1px solid var(--gold-dim)' }
                  : { background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <TeamLogo team={team} size={28} />
                <span className="min-w-0">
                  <span className="block text-[10px]" style={{ color: 'var(--text-dim)' }}>GM</span>
                  <span className="block text-sm font-semibold truncate" style={{ color: active ? 'var(--gold)' : 'var(--text)' }}>{team}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <AvailabilityGrid
        availability={availability}
        startDate={round.startDate}
        onToggle={(day, hour) => update(a => toggleHour(a, day, hour))}
        onFillEvenings={day => update(a => fillEvenings(a, day))}
        onClear={() => update(clearAvailability)}
      />

      <div className="rounded-xl px-4 py-3 space-y-1.5" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <h3 className="font-display text-xs font-bold tracking-widest" style={{ color: 'var(--text-sec)' }}>SLOT IN COMUNE</h3>
        {report.windows.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Nessuna ora in comune per ora.</p>
        ) : (
          <>
            <p className="text-xs" style={{ color: 'var(--text-sec)' }}>
              {report.commonHours} {report.commonHours === 1 ? 'ora' : 'ore'} · punteggio {report.commonScore}
            </p>
            <ul className="space-y-0.5">
              {report.windows.map(w => (
                <li key={`${w.day}-${w.startHour}`} className="text-sm font-semibold" style={{ color: 'var(--gold)' }}>
                  {formatWindow(round.startDate, w)}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <NotificationPreview series={series} round={round} report={report} />
    </div>
  )
}

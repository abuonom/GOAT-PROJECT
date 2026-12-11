'use client'

import { dayLabel, weightedScore } from '@/lib/playoffs/availability'
import { HOUR_WEIGHTS } from '@/lib/playoffs/config'
import type { Availability } from '@/lib/playoffs/types'

interface Props {
  availability: Availability
  startDate: string
  onToggle: (day: number, hour: number) => void
  onFillEvenings: (day: number | null) => void
  onClear: () => void
}

const hourLabel = (hour: number) => String(hour).padStart(2, '0')

function cellStyle(free: boolean, weight: number): React.CSSProperties {
  if (free) {
    return weight >= 3
      ? { background: 'var(--gold)', color: '#000', border: '1px solid var(--gold)' }
      : { background: 'var(--gold-bg2)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }
  }
  return {
    background: weight === 0 ? 'transparent' : 'var(--surface2)',
    color: 'var(--text-dim)',
    border: '1px solid var(--border)',
    opacity: weight === 0 ? 0.55 : 1,
  }
}

export default function AvailabilityGrid({ availability, startDate, onToggle, onFillEvenings, onClear }: Props) {
  const days = availability.length

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => onFillEvenings(null)}
          className="text-xs font-semibold px-3 py-1.5 rounded-lg"
          style={{ background: 'var(--gold-bg)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }}>
          Tutte le sere (18-24)
        </button>
        <button onClick={onClear}
          className="text-xs font-semibold px-3 py-1.5 rounded-lg"
          style={{ background: 'transparent', color: 'var(--text-sec)', border: '1px solid var(--border)' }}>
          Cancella tutto
        </button>
        <span className="ml-auto text-xs" style={{ color: 'var(--text-sec)' }}>
          Punteggio: <strong style={{ color: 'var(--gold)' }}>{weightedScore(availability)}</strong>
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <div className="grid min-w-max p-2 gap-1" style={{ gridTemplateColumns: `2.25rem repeat(${days}, minmax(3.75rem, 1fr))` }}>
          <div />
          {availability.map((_, day) => (
            <button key={day} onClick={() => onFillEvenings(day)}
              title="Segna tutte le sere di questo giorno"
              className="text-[11px] font-black font-display tracking-wide py-1 rounded"
              style={{ color: 'var(--text)', background: 'var(--surface2)', border: '1px solid var(--border)', touchAction: 'manipulation' }}>
              {dayLabel(startDate, day)}
            </button>
          ))}

          {HOUR_WEIGHTS.map((weight, hour) => (
            <Row key={hour} hour={hour} weight={weight} availability={availability} onToggle={onToggle} />
          ))}
        </div>
      </div>

      <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
        Tocca un&apos;ora per segnarla. Dalle 18 alle 24 vale 3, dalle 8 alle 18 vale 1, di notte non conta.
        Tocca il giorno in alto per segnare tutte le sere di quel giorno.
      </p>
    </div>
  )
}

function Row({ hour, weight, availability, onToggle }: {
  hour: number
  weight: number
  availability: Availability
  onToggle: (day: number, hour: number) => void
}) {
  return (
    <>
      <div className="text-[10px] font-bold text-right pr-1 self-center" style={{ color: weight >= 3 ? 'var(--gold)' : 'var(--text-dim)' }}>
        {hourLabel(hour)}
      </div>
      {availability.map((hours, day) => (
        <button key={day}
          onClick={() => onToggle(day, hour)}
          aria-pressed={hours[hour]}
          aria-label={`Giorno ${day + 1}, ore ${hourLabel(hour)}`}
          className="h-7 rounded text-[10px] font-bold"
          style={{ ...cellStyle(hours[hour], weight), touchAction: 'manipulation' }}>
          {hours[hour] ? '✓' : ''}
        </button>
      ))}
    </>
  )
}

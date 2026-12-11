'use client'

import { dayLabel, weightedScore } from '@/lib/playoffs/availability'
import { HOUR_WEIGHTS } from '@/lib/playoffs/config'
import type { Availability } from '@/lib/playoffs/types'

interface Props {
  availability: Availability
  startDate: string
  /** Giorni già confermati da questo GM: bloccati, non più modificabili. */
  confirmed: boolean[]
  onToggle: (day: number, hour: number) => void
  onFillEvenings: (day: number | null) => void
  onClear: () => void
  onConfirmDay: (day: number) => void
  onConfirmAll: () => void
  /** Solo mock/admin: sblocca un giorno per poter riprovare il flusso. */
  onUnlockDay: (day: number) => void
}

const hourLabel = (hour: number) => String(hour).padStart(2, '0')

function cellStyle(free: boolean, weight: number, locked: boolean): React.CSSProperties {
  const base: React.CSSProperties = locked ? { opacity: 0.6, cursor: 'not-allowed' } : {}
  if (free) {
    return {
      ...base,
      ...(weight >= 3
        ? { background: 'var(--gold)', color: '#000', border: '1px solid var(--gold)' }
        : { background: 'var(--gold-bg2)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }),
    }
  }
  return {
    background: weight === 0 ? 'transparent' : 'var(--surface2)',
    color: 'var(--text-dim)',
    border: '1px solid var(--border)',
    opacity: locked ? 0.45 : weight === 0 ? 0.55 : 1,
    cursor: locked ? 'not-allowed' : undefined,
  }
}

export default function AvailabilityGrid({
  availability, startDate, confirmed, onToggle, onFillEvenings, onClear, onConfirmDay, onConfirmAll, onUnlockDay,
}: Props) {
  const days = availability.length
  const allConfirmed = confirmed.every(Boolean)

  function confirmDay(day: number) {
    const label = dayLabel(startDate, day)
    if (window.confirm(`Confermare ${label}? Dopo la conferma non potrai più modificare gli orari di questo giorno.`)) {
      onConfirmDay(day)
    }
  }

  function confirmAll() {
    if (window.confirm('Confermare tutti i giorni? Dopo la conferma non potrai più modificarli.')) onConfirmAll()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => onFillEvenings(null)} disabled={allConfirmed}
          className="text-xs font-semibold px-3 py-1.5 rounded-lg disabled:opacity-40"
          style={{ background: 'var(--gold-bg)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }}>
          Tutte le sere (18-24)
        </button>
        <button onClick={onClear} disabled={allConfirmed}
          className="text-xs font-semibold px-3 py-1.5 rounded-lg disabled:opacity-40"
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
            <button key={day} onClick={() => onFillEvenings(day)} disabled={confirmed[day]}
              title="Segna tutte le sere di questo giorno"
              className="text-[11px] font-black font-display tracking-wide py-1 rounded disabled:cursor-not-allowed"
              style={{ color: 'var(--text)', background: 'var(--surface2)', border: '1px solid var(--border)', touchAction: 'manipulation' }}>
              {dayLabel(startDate, day)}
            </button>
          ))}

          <div className="text-[9px] font-bold text-right pr-1 self-center" style={{ color: 'var(--text-dim)' }}>OK</div>
          {availability.map((_, day) => (
            confirmed[day] ? (
              <div key={day} className="text-center leading-tight">
                <div className="text-[10px] font-bold" style={{ color: '#4ade80' }}>🔒 Confermato</div>
                <button onClick={() => onUnlockDay(day)} className="text-[9px] underline" style={{ color: 'var(--text-dim)' }}>
                  sblocca (mock)
                </button>
              </div>
            ) : (
              <button key={day} onClick={() => confirmDay(day)}
                className="text-[10px] font-bold py-1 rounded"
                style={{ background: 'rgba(74,222,128,0.1)', color: '#4ade80', border: '1px solid rgba(74,222,128,0.25)', touchAction: 'manipulation' }}>
                Conferma
              </button>
            )
          ))}

          {HOUR_WEIGHTS.map((weight, hour) => (
            <Row key={hour} hour={hour} weight={weight} availability={availability} confirmed={confirmed} onToggle={onToggle} />
          ))}
        </div>
      </div>

      {!allConfirmed && (
        <button onClick={confirmAll}
          className="w-full text-xs font-semibold px-3 py-2 rounded-lg"
          style={{ background: 'rgba(74,222,128,0.1)', color: '#4ade80', border: '1px solid rgba(74,222,128,0.25)' }}>
          Conferma tutti i giorni
        </button>
      )}

      <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
        Tocca un&apos;ora per segnarla. Dalle 18 alle 24 vale 3, dalle 8 alle 18 vale 1, di notte non conta.
        Quando confermi un giorno non puoi più modificarlo, e gli orari in comune di quel giorno si vedono solo
        quando lo ha confermato anche l&apos;altro GM. Puoi confermare anche un giorno vuoto: significa che non ci sei.
      </p>
    </div>
  )
}

function Row({ hour, weight, availability, confirmed, onToggle }: {
  hour: number
  weight: number
  availability: Availability
  confirmed: boolean[]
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
          disabled={confirmed[day]}
          aria-pressed={hours[hour]}
          aria-label={`Giorno ${day + 1}, ore ${hourLabel(hour)}${confirmed[day] ? ' (confermato)' : ''}`}
          className="h-7 rounded text-[10px] font-bold"
          style={{ ...cellStyle(hours[hour], weight, confirmed[day]), touchAction: 'manipulation' }}>
          {hours[hour] ? '✓' : ''}
        </button>
      ))}
    </>
  )
}

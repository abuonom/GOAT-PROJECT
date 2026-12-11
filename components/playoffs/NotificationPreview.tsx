'use client'

import TeamLogo from '@/components/TeamLogo'
import { formatWindow } from '@/lib/playoffs/availability'
import type { Round, Series, SeriesReport, Side } from '@/lib/playoffs/types'

interface Props {
  series: Series
  round: Round
  report: SeriesReport
}

const MAX_LISTED_WINDOWS = 6

function messageFor(side: Side, series: Series, round: Round, report: SeriesReport): { text: string; lines: string[]; tone: 'good' | 'warn' | 'wait' } {
  const opponent = side === 'A' ? series.franchiseB : series.franchiseA
  const opponentHasNoInput = side === 'A' ? report.noInputB : report.noInputA
  const meHasNoInput = side === 'A' ? report.noInputA : report.noInputB

  if (meHasNoInput) {
    return { text: 'Non hai ancora inserito la tua disponibilità per questo turno.', lines: [], tone: 'wait' }
  }
  if (opponentHasNoInput) {
    return { text: `${opponent} non ha ancora inserito la disponibilità.`, lines: [], tone: 'wait' }
  }
  if (report.windows.length === 0) {
    return {
      text: `Nessuna ora in comune con ${opponent}. Provate ad ampliare la disponibilità, soprattutto la sera.`,
      lines: [],
      tone: 'warn',
    }
  }

  const sorted = [...report.windows].sort((x, y) => y.weight - x.weight || x.day - y.day || x.startHour - y.startHour)
  const lines = sorted.slice(0, MAX_LISTED_WINDOWS).map(w => formatWindow(round.startDate, w))
  const extra = sorted.length - lines.length

  return {
    text: `Tu e ${opponent} avete ${report.windows.length} ${report.windows.length === 1 ? 'finestra' : 'finestre'} in comune (migliori per prime):`,
    lines: extra > 0 ? [...lines, `…e altre ${extra}`] : lines,
    tone: 'good',
  }
}

const TONE_STYLE = {
  good: { border: 'rgba(74,222,128,0.35)', bg: 'rgba(74,222,128,0.06)', accent: '#4ade80' },
  warn: { border: 'rgba(251,146,60,0.35)', bg: 'rgba(251,146,60,0.06)', accent: '#fb923c' },
  wait: { border: 'var(--border)', bg: 'var(--surface)', accent: 'var(--text-sec)' },
} as const

/** Anteprima (mock) di ciò che riceverebbe ciascun GM: nessun invio reale. */
export default function NotificationPreview({ series, round, report }: Props) {
  const sides: Side[] = ['A', 'B']

  return (
    <div className="space-y-2">
      <h3 className="font-display text-xs font-bold tracking-widest" style={{ color: 'var(--text-sec)' }}>
        COMUNICAZIONE AI GM (ANTEPRIMA)
      </h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {sides.map(side => {
          const team = side === 'A' ? series.franchiseA : series.franchiseB
          const msg = messageFor(side, series, round, report)
          const tone = TONE_STYLE[msg.tone]
          return (
            <div key={side} className="rounded-xl px-4 py-3 space-y-2"
              style={{ background: tone.bg, border: `1px solid ${tone.border}` }}>
              <div className="flex items-center gap-2">
                <TeamLogo team={team} size={22} />
                <span className="text-xs font-bold" style={{ color: 'var(--text)' }}>GM {team}</span>
              </div>
              <p className="text-sm" style={{ color: 'var(--text)' }}>{msg.text}</p>
              {msg.lines.length > 0 && (
                <ul className="space-y-0.5">
                  {msg.lines.map(line => (
                    <li key={line} className="text-xs font-semibold" style={{ color: tone.accent }}>{line}</li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

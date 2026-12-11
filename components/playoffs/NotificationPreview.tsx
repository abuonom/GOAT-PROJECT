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
  const myConfirmed = side === 'A' ? report.confirmedDaysA : report.confirmedDaysB
  const opponentConfirmed = side === 'A' ? report.confirmedDaysB : report.confirmedDaysA
  const bothDays = report.revealedDays.filter(Boolean).length

  // Il GM non vede nulla dell'altro finché non ha confermato i propri giorni.
  if (myConfirmed === 0) {
    return { text: 'Conferma gli orari di almeno un giorno: vedrai gli orari in comune appena li conferma anche l\'altro GM.', lines: [], tone: 'wait' }
  }
  if (bothDays === 0) {
    return {
      text: `Hai confermato ${myConfirmed} ${myConfirmed === 1 ? 'giorno' : 'giorni'}. Aspetti che ${opponent} confermi i suoi.`,
      lines: [],
      tone: 'wait',
    }
  }
  if (report.revealedWindows.length === 0) {
    return {
      text: `Nessuna ora in comune con ${opponent} nei giorni confermati da entrambi (${bothDays}).`,
      lines: [],
      tone: 'warn',
    }
  }

  const sorted = [...report.revealedWindows].sort((x, y) => y.weight - x.weight || x.day - y.day || x.startHour - y.startHour)
  const lines = sorted.slice(0, MAX_LISTED_WINDOWS).map(w => formatWindow(round.startDate, w))
  const extra = sorted.length - lines.length
  const pendingNote = report.pendingDays > 0 ? ` Altri ${report.pendingDays} giorni sono ancora in attesa di conferma (${opponent}: ${opponentConfirmed} confermati).` : ''

  return {
    text: `Tu e ${opponent} avete ${report.revealedWindows.length} ${report.revealedWindows.length === 1 ? 'finestra' : 'finestre'} in comune (migliori per prime).${pendingNote}`,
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

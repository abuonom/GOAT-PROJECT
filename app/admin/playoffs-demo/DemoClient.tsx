'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import AvailabilityGrid from '@/components/playoffs/AvailabilityGrid'
import TeamLogo from '@/components/TeamLogo'
import {
  clearAvailability,
  emptyAvailability,
  fillEvenings,
  formatWindow,
  lockConfirmedDays,
  seriesReport,
  summarizeWindows,
  toggleHour,
  todayInRome,
} from '@/lib/playoffs/availability'
import { TEAM_NAMES } from '@/lib/nba/teamLogos'
import type { Availability, Side } from '@/lib/playoffs/types'

const DAY_OPTIONS = [2, 3, 4] as const
const FIELD_STYLE: React.CSSProperties = { background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border2)' }

interface Match {
  teamA: string
  teamB: string
  days: number
  startDate: string
}

type Sides<T> = Record<Side, T>

export default function DemoClient() {
  const router = useRouter()
  const [match, setMatch] = useState<Match | null>(null)

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <header className="sticky top-0 z-40" style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button onClick={() => router.push('/dashboard')} className="text-xs font-semibold" style={{ color: 'var(--text-sec)' }}>
            ← Dashboard
          </button>
          <span className="font-display text-lg font-black tracking-wider" style={{ color: 'var(--gold)' }}>
            DISPONIBILITÀ ORARIA
          </span>
          <span className="text-[10px] font-black px-2 py-1 rounded" style={{ background: 'rgba(251,146,60,0.12)', color: '#fb923c' }}>DEMO</span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-5 space-y-5">
        <p className="text-xs rounded-xl px-4 py-2.5"
          style={{ background: 'rgba(251,146,60,0.06)', border: '1px solid rgba(251,146,60,0.3)', color: '#fb923c' }}>
          <strong>DEMO</strong> · dati di prova solo su questa pagina. Non viene salvato niente e nessun GM vede nulla.
          Ricaricando la pagina si riparte da zero.
        </p>

        {match
          ? <Demo key={`${match.teamA}-${match.teamB}-${match.startDate}-${match.days}`} match={match} onExit={() => setMatch(null)} />
          : <Setup onStart={setMatch} />}
      </main>
    </div>
  )
}

function Setup({ onStart }: { onStart: (match: Match) => void }) {
  const [teamA, setTeamA] = useState('')
  const [teamB, setTeamB] = useState('')
  const [days, setDays] = useState<number>(3)
  const [startDate, setStartDate] = useState(() => todayInRome())
  const ready = teamA !== '' && teamB !== '' && teamA !== teamB && startDate !== ''

  const pickers: ReadonlyArray<{ label: string; value: string; set: (v: string) => void; other: string }> = [
    { label: '1ª SQUADRA', value: teamA, set: setTeamA, other: teamB },
    { label: '2ª SQUADRA', value: teamB, set: setTeamB, other: teamA },
  ]

  return (
    <div className="rounded-xl p-5 space-y-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
      <h2 className="font-display text-sm font-black tracking-widest" style={{ color: 'var(--text-sec)' }}>SCEGLI LA PARTITA</h2>

      {pickers.map(({ label, value, set, other }) => (
        <label key={label} className="block text-[10px] font-bold tracking-widest" style={{ color: 'var(--text-dim)' }}>
          {label}
          <span className="mt-1 flex items-center gap-2">
            {value ? <TeamLogo team={value} size={28} /> : <span className="w-7" />}
            <select value={value} onChange={e => set(e.target.value)}
              className="min-w-0 flex-1 rounded-lg px-3 py-2 text-sm font-semibold" style={FIELD_STYLE}>
              <option value="">Seleziona…</option>
              {TEAM_NAMES.filter(name => name !== other).map(name => <option key={name} value={name}>{name}</option>)}
            </select>
          </span>
        </label>
      ))}

      <div className="grid grid-cols-2 gap-3">
        <label className="text-[10px] font-bold tracking-widest" style={{ color: 'var(--text-dim)' }}>
          PRIMO GIORNO
          <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
            className="mt-1 w-full rounded-lg px-3 py-2 text-sm font-semibold" style={FIELD_STYLE} />
        </label>
        <label className="text-[10px] font-bold tracking-widest" style={{ color: 'var(--text-dim)' }}>
          GIORNI DISPONIBILI
          <select value={days} onChange={e => setDays(Number(e.target.value))}
            className="mt-1 w-full rounded-lg px-3 py-2 text-sm font-semibold" style={FIELD_STYLE}>
            {DAY_OPTIONS.map(n => <option key={n} value={n}>{n} giorni</option>)}
          </select>
        </label>
      </div>

      <button disabled={!ready} onClick={() => onStart({ teamA, teamB, days, startDate })}
        className="w-full text-sm font-black tracking-wide px-4 py-3 rounded-xl font-display disabled:opacity-40"
        style={{ background: 'var(--gold)', color: '#000' }}>
        AVVIA LA DEMO
      </button>
    </div>
  )
}

function Demo({ match, onExit }: { match: Match; onExit: () => void }) {
  const { teamA, teamB, days, startDate } = match
  const [side, setSide] = useState<Side>('A')
  const [over, setOver] = useState(false)
  const [availability, setAvailability] = useState<Sides<Availability>>(() => ({ A: emptyAvailability(days), B: emptyAvailability(days) }))
  const [confirmed, setConfirmed] = useState<Sides<boolean[]>>(() => ({ A: Array(days).fill(false), B: Array(days).fill(false) }))

  const name: Sides<string> = { A: teamA, B: teamB }
  const other: Side = side === 'A' ? 'B' : 'A'
  const report = seriesReport({ id: 'demo' }, { durationDays: days }, availability.A, availability.B, confirmed.A, confirmed.B)
  const visible = summarizeWindows(report.revealedWindows)
  const sortedWindows = [...report.revealedWindows].sort((x, y) => y.weight - x.weight || x.day - y.day || x.startHour - y.startHour)

  const edit = (change: (current: Availability) => Availability) =>
    setAvailability(all => ({ ...all, [side]: lockConfirmedDays(all[side], change(all[side]), confirmed[side]) }))
  // Una conferma non si toglie mai: si unisce sempre a quelle già date.
  const confirm = (change: (flags: boolean[]) => boolean[]) =>
    setConfirmed(all => ({ ...all, [side]: change(all[side]).map((flag, day) => flag || all[side][day]) }))

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 rounded-xl px-4 py-3" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <span className="flex items-center gap-2 min-w-0">
          <TeamLogo team={teamA} size={28} />
          <span className="text-xs font-bold" style={{ color: 'var(--text-dim)' }}>vs</span>
          <TeamLogo team={teamB} size={28} />
          <span className="text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>{teamA} - {teamB}</span>
        </span>
        <button onClick={onExit} className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg shrink-0"
          style={{ background: 'transparent', color: 'var(--text-sec)', border: '1px solid var(--border)' }}>
          Cambia partita
        </button>
      </div>

      <div className="space-y-2">
        <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>Stai compilando come:</p>
        <div className="grid grid-cols-2 gap-2">
          {(['A', 'B'] as const).map(s => {
            const active = s === side
            const count = s === 'A' ? report.confirmedDaysA : report.confirmedDaysB
            return (
              <button key={s} onClick={() => setSide(s)} aria-pressed={active}
                className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-left"
                style={active ? { background: 'var(--gold-bg)', border: '1px solid var(--gold-dim)' } : { background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <TeamLogo team={name[s]} size={28} />
                <span className="min-w-0">
                  <span className="block text-[10px]" style={{ color: 'var(--text-dim)' }}>GM · {count}/{days} giorni confermati</span>
                  <span className="block text-sm font-semibold truncate" style={{ color: active ? 'var(--gold)' : 'var(--text)' }}>{name[s]}</span>
                </span>
              </button>
            )
          })}
        </div>
        <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
          Vista del GM {name[side]}: gli orari di {name[other]} restano nascosti finché non confermate entrambi lo stesso giorno.
        </p>
      </div>

      <AvailabilityGrid
        availability={availability[side]}
        startDate={startDate}
        confirmed={over ? confirmed[side].map(() => true) : confirmed[side]}
        onToggle={(day, hour) => edit(a => toggleHour(a, day, hour))}
        onFillEvenings={day => edit(a => fillEvenings(a, day))}
        onClear={() => edit(clearAvailability)}
        onConfirmDay={day => confirm(flags => flags.map((flag, d) => flag || d === day))}
        onConfirmAll={() => confirm(flags => flags.map(() => true))}
      />

      <div className="rounded-xl px-4 py-3 space-y-1.5" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <h3 className="font-display text-xs font-bold tracking-widest" style={{ color: 'var(--text-sec)' }}>SLOT IN COMUNE</h3>
        {report.pendingDays > 0 && (
          <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
            {report.pendingDays} {report.pendingDays === 1 ? 'giorno' : 'giorni'} su {days} in attesa: gli orari in comune si vedono solo dopo la conferma di entrambi i GM.
          </p>
        )}
        {report.revealedWindows.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
            {report.revealedDays.some(Boolean) ? 'Nessuna ora in comune nei giorni confermati da entrambi.' : 'Nessun giorno confermato da entrambi.'}
          </p>
        ) : (
          <>
            <p className="text-xs" style={{ color: 'var(--text-sec)' }}>
              {visible.hours} {visible.hours === 1 ? 'ora' : 'ore'} in comune · le migliori per prime
            </p>
            <ul className="space-y-0.5">
              {sortedWindows.map(w => (
                <li key={`${w.day}-${w.startHour}`} className="text-sm font-semibold" style={{ color: 'var(--gold)' }}>
                  {formatWindow(startDate, w)}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="rounded-xl px-4 py-3 space-y-3" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-sec)' }}>
          <input type="checkbox" checked={over} onChange={e => setOver(e.target.checked)} />
          Simula la fine del turno (resoconto di chi è stato più disponibile)
        </label>
        {over && (
          <>
            <div className="grid grid-cols-2 gap-2 text-center">
              {(['A', 'B'] as const).map(s => {
                const score = s === 'A' ? report.scoreA : report.scoreB
                const best = report.mostAvailable === s
                return (
                  <div key={s} className="rounded-lg py-2 px-2"
                    style={{ background: best ? 'var(--gold-bg)' : 'var(--surface2)', border: `1px solid ${best ? 'var(--gold-dim)' : 'var(--border)'}` }}>
                    <div className="text-[10px] truncate" style={{ color: 'var(--text-dim)' }}>{name[s]}</div>
                    <div className="font-display text-2xl font-black leading-none mt-0.5" style={{ color: best ? 'var(--gold)' : 'var(--text)' }}>{score}</div>
                  </div>
                )
              })}
            </div>
            <p className="text-xs font-semibold" style={{ color: 'var(--gold)' }}>
              {report.noInputA && report.noInputB
                ? 'Nessuno dei due GM ha inserito la disponibilità.'
                : report.noInputA ? `${teamA} non ha inserito nessuna disponibilità.`
                : report.noInputB ? `${teamB} non ha inserito nessuna disponibilità.`
                : report.mostAvailable === 'tie' ? 'Disponibilità equivalente.'
                : `Più disponibile: ${name[report.mostAvailable]}.`}
            </p>
            <p className="text-xs" style={{ color: report.windows.length === 0 ? '#fb923c' : 'var(--text-sec)' }}>
              {report.windows.length === 0 ? 'Nessuna ora in comune.' : `In comune: ${report.windows.map(w => formatWindow(startDate, w)).join(' · ')}`}
            </p>
          </>
        )}
      </div>
    </div>
  )
}

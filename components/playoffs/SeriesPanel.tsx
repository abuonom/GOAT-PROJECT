'use client'

import { useState } from 'react'
import TeamLogo from '@/components/TeamLogo'
import AvailabilityGrid from './AvailabilityGrid'
import {
  buildSavePayload,
  clearAvailability,
  decodeHours,
  fillEvenings,
  formatWindow,
  lockConfirmedDays,
  normalizeConfirmed,
  summarizeWindows,
  toggleHour,
} from '@/lib/playoffs/availability'
import type { Availability, SeriesView } from '@/lib/playoffs/types'

interface Props {
  view: SeriesView
  /** Dopo ogni salvataggio riuscito: ricarica i dati dal server. */
  onChanged: () => Promise<void> | void
}

const MAX_LISTED_WINDOWS = 8

function initialDraft(view: SeriesView): Availability {
  return Array.from({ length: view.windowDays }, (_, day) => decodeHours(view.myHours[day]))
}

function sameHours(a: Availability, b: Availability): boolean {
  return a.every((hours, day) => hours.every((free, hour) => free === b[day]?.[hour]))
}

export default function SeriesPanel({ view, onChanged }: Props) {
  const { series, mySide } = view
  const confirmed = normalizeConfirmed(view.myConfirmed, view.windowDays)
  const [saved, setSaved] = useState<Availability>(() => initialDraft(view))
  const [draft, setDraft] = useState<Availability>(() => initialDraft(view))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Un giorno confermato (anche da un'altra scheda) mostra sempre ciò che è salvato sul server, non la bozza locale.
  const serverDraft = initialDraft(view)
  const shown = draft.map((hours, day) => (confirmed[day] ? serverDraft[day] : hours))

  const dirty = !sameHours(shown, saved.map((hours, day) => (confirmed[day] ? serverDraft[day] : hours)))
  const opponent = mySide === 'A' ? series.franchiseB : series.franchiseA
  const allConfirmed = confirmed.every(Boolean)
  const editable = mySide !== null && !view.over && !series.played

  const update = (change: (current: Availability) => Availability) =>
    setDraft(current => lockConfirmedDays(current, change(current), confirmed))

  async function save(confirmDays: ReadonlySet<number>) {
    setBusy(true)
    setError(null)
    try {
      const days = buildSavePayload(shown, confirmed, confirmDays)
      const res = await fetch('/api/playoffs/availability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seriesId: series.id, days }),
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        setError(json.error ?? 'Salvataggio non riuscito')
        await onChanged()
        return
      }
      setSaved(shown)
      await onChanged()
    } catch {
      setError('Connessione assente: riprova')
    } finally {
      setBusy(false)
    }
  }

  const visible = summarizeWindows(view.revealedWindows)
  const sortedWindows = [...view.revealedWindows].sort((x, y) => y.weight - x.weight || x.day - y.day || x.startHour - y.startHour)

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 rounded-xl px-4 py-3" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <TeamLogo team={series.franchiseA} size={28} />
        <span className="text-xs font-bold" style={{ color: 'var(--text-dim)' }}>vs</span>
        <TeamLogo team={series.franchiseB} size={28} />
        <span className="min-w-0 text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>
          {series.franchiseA} - {series.franchiseB}
        </span>
        <span className="ml-auto text-[11px] shrink-0" style={{ color: 'var(--text-dim)' }}>
          {series.bestOf === 1 ? 'Partita secca' : `Al meglio delle ${series.bestOf}`}
        </span>
      </div>

      {mySide === null && (
        <p className="text-xs rounded-xl px-4 py-3" style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-sec)' }}>
          Non sei uno dei due GM di questa serie: vedi solo a che punto sono le conferme. Gli orari li inseriscono i due GM.
          Giorni confermati: {series.franchiseA} {view.confirmedDaysA}/{view.windowDays}, {series.franchiseB} {view.confirmedDaysB}/{view.windowDays}.
        </p>
      )}

      {mySide !== null && (
        <>
          {!editable && (
            <p className="text-xs rounded-xl px-4 py-3" style={{ background: 'rgba(251,146,60,0.06)', border: '1px solid rgba(251,146,60,0.3)', color: '#fb923c' }}>
              {series.played ? 'Serie già giocata.' : 'La finestra di questa serie è conclusa: gli orari non si modificano più.'}
            </p>
          )}

          <AvailabilityGrid
            availability={shown}
            startDate={view.windowStart}
            confirmed={editable ? confirmed : confirmed.map(() => true)}
            busy={busy}
            onToggle={(day, hour) => update(a => toggleHour(a, day, hour))}
            onFillEvenings={day => update(a => fillEvenings(a, day))}
            onClear={() => update(clearAvailability)}
            onConfirmDay={day => save(new Set([day]))}
            onConfirmAll={() => save(new Set(confirmed.flatMap((done, day) => (done ? [] : [day]))))}
          />

          {editable && !allConfirmed && (
            <button onClick={() => save(new Set())} disabled={busy || !dirty}
              className="w-full text-sm font-black tracking-wide px-3 py-3 rounded-xl font-display disabled:opacity-40"
              style={{ background: 'var(--gold)', color: '#000' }}>
              {busy ? 'SALVATAGGIO…' : dirty ? 'SALVA BOZZA' : 'BOZZA SALVATA'}
            </button>
          )}
          {error && (
            <p role="alert" className="text-xs rounded-lg px-3 py-2"
              style={{ background: 'rgba(239,68,68,0.08)', color: '#f87171', border: '1px solid rgba(239,68,68,0.2)' }}>
              {error}
            </p>
          )}
        </>
      )}

      <div className="rounded-xl px-4 py-3 space-y-1.5" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <h3 className="font-display text-xs font-bold tracking-widest" style={{ color: 'var(--text-sec)' }}>SLOT IN COMUNE</h3>
        {view.pendingDays > 0 && (
          <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
            {view.pendingDays} {view.pendingDays === 1 ? 'giorno' : 'giorni'} su {view.windowDays} in attesa: gli orari in comune si vedono
            solo dopo la conferma di entrambi i GM{mySide !== null ? ` (${opponent} ha confermato ${mySide === 'A' ? view.confirmedDaysB : view.confirmedDaysA})` : ''}.
          </p>
        )}
        {view.revealedWindows.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
            {view.revealedDays.some(Boolean) ? 'Nessuna ora in comune nei giorni confermati da entrambi.' : 'Nessun giorno confermato da entrambi.'}
          </p>
        ) : (
          <>
            <p className="text-xs" style={{ color: 'var(--text-sec)' }}>
              {visible.hours} {visible.hours === 1 ? 'ora' : 'ore'} in comune · le migliori per prime
            </p>
            <ul className="space-y-0.5">
              {sortedWindows.slice(0, MAX_LISTED_WINDOWS).map(w => (
                <li key={`${w.day}-${w.startHour}`} className="text-sm font-semibold" style={{ color: 'var(--gold)' }}>
                  {formatWindow(view.windowStart, w)}
                </li>
              ))}
              {sortedWindows.length > MAX_LISTED_WINDOWS && (
                <li className="text-xs" style={{ color: 'var(--text-dim)' }}>…e altre {sortedWindows.length - MAX_LISTED_WINDOWS}</li>
              )}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}

'use client'

import { useState } from 'react'
import { createRookieForRoster } from '@/lib/league/roster'

const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C']

interface Props {
  onAdded: () => void
  onError: (msg: string) => void
}

// Rookie creati nel gioco: non sono in NBA2K API, quindi si inseriscono a mano.
export default function AddRookieForm({ onAdded, onError }: Props) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [overall, setOverall] = useState('')
  const [draftYear, setDraftYear] = useState('2027')
  const [positions, setPositions] = useState<string[]>([])
  const [heightFeet, setHeightFeet] = useState('')
  const [heightIn, setHeightIn] = useState('')
  const [weight, setWeight] = useState('')
  const [busy, setBusy] = useState(false)

  function togglePosition(p: string) {
    setPositions(prev => (prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p]))
  }

  async function submit() {
    const feet = Number(heightFeet)
    const inches = Number(heightIn)
    if (!Number.isInteger(feet) || feet < 5 || feet > 7 || !Number.isInteger(inches) || inches < 0 || inches > 11) {
      onError('Altezza non valida: piedi 5–7 e pollici 0–11')
      return
    }
    setBusy(true)
    const result = await createRookieForRoster({
      name,
      overall: Number(overall),
      draftYear: Number(draftYear),
      positions,
      heightInches: Number(heightFeet) * 12 + Number(heightIn),
      weightLbs: Number(weight),
    })
    setBusy(false)
    if (result.error) { onError(result.error); return }
    setName(''); setOverall(''); setPositions([]); setHeightFeet(''); setHeightIn(''); setWeight(''); setOpen(false)
    onAdded()
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full rounded-xl py-3 text-sm"
        style={{ border: '1px dashed var(--border2)', color: 'var(--gold)' }}
      >
        + Aggiungi rookie creato nel gioco
      </button>
    )
  }

  const inputStyle = { background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }

  return (
    <div className="rounded-xl p-4 space-y-3" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
      <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
        Rookie della classe draft creata nel gioco (2027 o successiva). Non presente nell&apos;API NBA2K.
      </p>
      <input placeholder="Nome" value={name} onChange={e => setName(e.target.value)} className="w-full rounded-lg px-3 py-2 text-sm" style={inputStyle} />
      <div className="flex gap-3">
        <input placeholder="Overall (40–99)" type="number" value={overall} onChange={e => setOverall(e.target.value)} className="flex-1 rounded-lg px-3 py-2 text-sm" style={inputStyle} />
        <input placeholder="Anno draft" type="number" min={2027} value={draftYear} onChange={e => setDraftYear(e.target.value)} className="flex-1 rounded-lg px-3 py-2 text-sm" style={inputStyle} />
      </div>
      <div className="flex gap-3">
        <input placeholder="Altezza (piedi)" type="number" min={5} max={7} value={heightFeet} onChange={e => setHeightFeet(e.target.value)} className="flex-1 rounded-lg px-3 py-2 text-sm" style={inputStyle} />
        <input placeholder="Pollici (0–11)" type="number" min={0} max={11} value={heightIn} onChange={e => setHeightIn(e.target.value)} className="flex-1 rounded-lg px-3 py-2 text-sm" style={inputStyle} />
        <input placeholder="Peso (lbs)" type="number" value={weight} onChange={e => setWeight(e.target.value)} className="flex-1 rounded-lg px-3 py-2 text-sm" style={inputStyle} />
      </div>
      <div className="flex gap-2">
        {POSITIONS.map(p => (
          <button
            key={p}
            type="button"
            onClick={() => togglePosition(p)}
            className="px-3 py-1.5 rounded-lg text-xs font-bold"
            style={{
              background: positions.includes(p) ? 'var(--gold)' : 'var(--surface2)',
              color: positions.includes(p) ? '#000' : 'var(--text-sec)',
              border: '1px solid var(--border)',
            }}
          >{p}</button>
        ))}
      </div>
      <div className="flex gap-3">
        <button onClick={() => setOpen(false)} className="flex-1 rounded-lg py-2 text-sm" style={{ border: '1px solid var(--border)', color: 'var(--text-sec)' }}>Annulla</button>
        <button
          onClick={submit}
          disabled={busy || !name || !overall || positions.length === 0 || !heightFeet || heightIn === '' || !weight}
          className="flex-1 rounded-lg py-2 text-sm font-bold disabled:opacity-50"
          style={{ background: 'var(--gold)', color: '#000' }}
        >{busy ? '...' : 'Aggiungi al roster'}</button>
      </div>
    </div>
  )
}

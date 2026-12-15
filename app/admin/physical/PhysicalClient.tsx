'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { parseHeightInches, parseWeightLbs } from '@/lib/players/physical'

interface PlayerRow { slug: string; name: string; height: string | null; weight: string | null }

const inputStyle = { background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }

// Altezza e peso dei giocatori: solo admin. L'altezza decide il livello massimo dei cartellini nel GM Shop.
export default function PhysicalClient() {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [onlyMissing, setOnlyMissing] = useState(true)
  const [players, setPlayers] = useState<PlayerRow[]>([])
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const params = new URLSearchParams()
    if (onlyMissing) params.set('missing', '1')
    if (q.trim()) params.set('q', q.trim())
    const res = await fetch(`/api/admin/player-physical?${params}`)
    const json = await res.json()
    setLoading(false)
    if (!res.ok) { setMsg({ text: json.error ?? 'Errore', ok: false }); return }
    setPlayers(json.players ?? [])
  }, [onlyMissing, q])

  useEffect(() => {
    const t = setTimeout(load, 250)
    return () => clearTimeout(t)
  }, [load])

  async function save(slug: string, heightInches: number, weightLbs: number) {
    const res = await fetch('/api/admin/player-physical', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, heightInches, weightLbs }),
    })
    const json = await res.json()
    if (!res.ok) { setMsg({ text: json.error ?? 'Errore', ok: false }); return }
    setMsg({ text: 'Salvato', ok: true })
    load()
  }

  return (
    <div className="min-h-screen pb-16" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      <header className="sticky top-0 z-10 border-b px-4 py-3 flex items-center justify-between" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
        <button onClick={() => router.push('/dashboard')} className="text-sm" style={{ color: 'var(--text-sec)' }}>← Dashboard</button>
        <h1 className="font-display text-xl font-black tracking-wide" style={{ color: 'var(--gold)' }}>ALTEZZA E PESO</h1>
        <span />
      </header>
      <main className="max-w-3xl mx-auto px-4 py-6 space-y-4">
        <p className="text-xs" style={{ color: 'var(--text-sec)' }}>
          L&apos;altezza decide il livello massimo dei cartellini nel GM Shop. Solo gli admin possono modificarla.
        </p>
        <div className="flex gap-3 items-center flex-wrap">
          <input placeholder="Cerca giocatore" value={q} onChange={e => setQ(e.target.value)} className="flex-1 min-w-48 rounded-lg px-3 py-2 text-sm" style={inputStyle} />
          <label className="text-xs flex items-center gap-2" style={{ color: 'var(--text-sec)' }}>
            <input type="checkbox" checked={onlyMissing} onChange={e => setOnlyMissing(e.target.checked)} />
            Solo senza altezza o peso
          </label>
        </div>
        {msg && <div className="text-sm" style={{ color: msg.ok ? '#4ade80' : '#f87171' }}>{msg.text}</div>}
        {loading && <div className="text-xs" style={{ color: 'var(--text-dim)' }}>Caricamento…</div>}
        <div className="space-y-2">
          {players.map(p => <Row key={p.slug} player={p} onSave={save} />)}
          {!loading && players.length === 0 && <div className="text-sm" style={{ color: 'var(--text-sec)' }}>Nessun giocatore.</div>}
        </div>
      </main>
    </div>
  )
}

function Row({ player, onSave }: { player: PlayerRow; onSave: (slug: string, h: number, w: number) => void }) {
  const h = parseHeightInches(player.height)
  const [feet, setFeet] = useState(h !== null ? String(Math.floor(h / 12)) : '')
  const [inches, setInches] = useState(h !== null ? String(h % 12) : '')
  const [weight, setWeight] = useState(String(parseWeightLbs(player.weight) ?? ''))
  const ready = feet !== '' && inches !== '' && weight !== ''
  return (
    <div className="rounded-xl p-3 flex items-center gap-2 flex-wrap" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
      <span className="flex-1 min-w-40 text-sm font-semibold truncate">{player.name}</span>
      <input type="number" placeholder="ft" min={5} max={7} value={feet} onChange={e => setFeet(e.target.value)} className="w-16 rounded-lg px-2 py-1.5 text-sm" style={inputStyle} />
      <input type="number" placeholder="in" min={0} max={11} value={inches} onChange={e => setInches(e.target.value)} className="w-16 rounded-lg px-2 py-1.5 text-sm" style={inputStyle} />
      <input type="number" placeholder="lbs" value={weight} onChange={e => setWeight(e.target.value)} className="w-20 rounded-lg px-2 py-1.5 text-sm" style={inputStyle} />
      <button
        disabled={!ready}
        onClick={() => onSave(player.slug, Number(feet) * 12 + Number(inches), Number(weight))}
        className="px-3 py-1.5 rounded-lg text-xs font-bold disabled:opacity-40"
        style={{ background: 'var(--gold)', color: '#000' }}
      >Salva</button>
    </div>
  )
}

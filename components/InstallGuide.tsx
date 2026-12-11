'use client'

import { useState, useSyncExternalStore } from 'react'

type Platform = 'ios' | 'android'

const GUIDES: Record<Platform, { label: string; browser: string; steps: string[] }> = {
  ios: {
    label: 'iPhone',
    browser: 'Apri il sito con Safari (Chrome su iPhone non permette di installare).',
    steps: [
      'Tocca ⋯ in basso a destra, poi "Condividi" (sulle versioni meno recenti di iOS il pulsante Condividi, con la freccia verso l\'alto, è già nella barra in basso).',
      'Nel foglio che si apre scorri verso il basso fino a "Aggiungi alla schermata Home" (se non la vedi, tocca "Altro" in fondo all\'elenco).',
      'Lascia attivo "Apri come app web" e conferma con "Aggiungi".',
    ],
  },
  android: {
    label: 'Android',
    browser: 'Apri il sito con Chrome.',
    steps: [
      'Tocca il menu ⋮ in alto a destra.',
      'Scegli "Installa app" (oppure "Aggiungi a schermata Home").',
      'Conferma con "Installa". L\'icona compare nella home e nel cassetto app.',
    ],
  },
}

function detectPlatform(): Platform {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ? 'ios' : 'android'
}

function isInstalled(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || window.matchMedia('(display-mode: standalone)').matches
}

// I valori del browser non cambiano durante la sessione: nessuna subscription necessaria.
const subscribeNoop = () => () => {}

export default function InstallGuide() {
  // Sul server si assume "già installata" così l'HTML iniziale non mostra la guida (niente mismatch di idratazione)
  const installed = useSyncExternalStore(subscribeNoop, isInstalled, () => true)
  const detected = useSyncExternalStore<Platform>(subscribeNoop, detectPlatform, () => 'android')
  const [chosen, setChosen] = useState<Platform | null>(null)
  const [open, setOpen] = useState(false)

  if (installed) return null

  const platform = chosen ?? detected

  const guide = GUIDES[platform]

  return (
    <section className="rounded-xl overflow-hidden" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
      <button
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left"
        style={{ cursor: 'pointer' }}>
        <span className="flex items-center gap-3">
          <span className="text-2xl">📲</span>
          <span>
            <span className="block font-display font-black text-base tracking-wide" style={{ color: 'var(--text)' }}>
              INSTALLA L&apos;APP
            </span>
            <span className="block text-xs mt-0.5" style={{ color: 'var(--text-sec)' }}>
              Aggiungi Goat League alla schermata Home
            </span>
          </span>
        </span>
        <span className="text-sm" style={{ color: 'var(--gold)' }}>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="px-5 pb-5 space-y-4" style={{ borderTop: '1px solid var(--border)' }}>
          <div className="flex gap-2 pt-4">
            {(Object.keys(GUIDES) as Platform[]).map(p => (
              <button key={p}
                onClick={() => setChosen(p)}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg"
                style={p === platform
                  ? { background: 'var(--gold-bg)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }
                  : { background: 'transparent', color: 'var(--text-sec)', border: '1px solid var(--border)' }}>
                {GUIDES[p].label}
              </button>
            ))}
          </div>

          <p className="text-sm" style={{ color: 'var(--text-sec)' }}>{guide.browser}</p>

          <ol className="space-y-2">
            {guide.steps.map((step, i) => (
              <li key={step} className="flex gap-3 text-sm" style={{ color: 'var(--text)' }}>
                <span className="font-display font-black shrink-0" style={{ color: 'var(--gold)' }}>{i + 1}.</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}

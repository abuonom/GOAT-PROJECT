'use client'

import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import type { GmShopAttribute } from '@/types/league'
import { BADGE_TIERS_2K27, calculateGain, calculateUpgradeCost, GM_SHOP_RULES, isPremiumAttribute, type BadgeTier } from '@/lib/gm-shop/rules'
import { BADGES, checkDeclaredAttributes, evaluateBadgePurchase, findBadge, maxTierForHeight, requirementsForTier } from '@/lib/gm-shop/badges'
import { parseHeightInches } from '@/lib/players/physical'
import PriceList from '@/components/PriceList'
import GamesProgress from '@/components/GamesProgress'

interface RosterEntry {
  slug: string
  name: string
  overall: number
  positions: string[]
  height: string | null
  upgradeCount: number
  upgrades: { attribute_key: string; old_value: number | null; new_value: number | null; gc_cost: number; badge_name: string | null; badge_tier: string | null }[]
}

interface RosterResponse {
  roster: RosterEntry[]
  balance: number
  gamesPlayed: number
}

interface Props { isSuperAdmin: boolean }

const CATEGORIES = ['Tiro', 'Finishing', 'Playmaking', 'Difesa', 'Atletismo', 'Badge'] as const

function ovrColor(v: number) {
  if (v >= 95) return '#fde047'
  if (v >= 90) return '#c084fc'
  if (v >= 85) return '#60a5fa'
  if (v >= 80) return '#4ade80'
  return 'var(--text-sec)'
}

// Un solo schermo: giocatore → attributo → valore → costo → Acquista.
// Il server ricalcola e valida tutto; qui la preview è solo per l'interfaccia.
export default function GmShopClient({ isSuperAdmin }: Props) {
  const router = useRouter()

  const [roster, setRoster] = useState<RosterResponse | null>(null)
  const [catalog, setCatalog] = useState<GmShopAttribute[]>([])
  const [tiers, setTiers] = useState<{ min_value: number; max_value: number | null; extra_gc: number }[]>([])
  const [loading, setLoading] = useState(true)
  const [shopOpen, setShopOpen] = useState(true)
  const [shopClosesAt, setShopClosesAt] = useState<string | null>(null)
  const [closesAtInput, setClosesAtInput] = useState('')
  const [savingClosesAt, setSavingClosesAt] = useState(false)
  const [togglingShop, setTogglingShop] = useState(false)

  const [selectedSlug, setSelectedSlug] = useState<string | null>(null)
  const [attr, setAttr] = useState<GmShopAttribute | null>(null)
  const [attrTab, setAttrTab] = useState<(typeof CATEGORIES)[number]>('Tiro')
  const [fromValue, setFromValue] = useState<number | ''>('')
  const [badgeName, setBadgeName] = useState('')
  // '' = non scelto, 'none' = il giocatore non ha il cartellino, altrimenti il livello attuale
  const [badgeTier, setBadgeTier] = useState<'' | 'none' | BadgeTier>('')
  const [declared, setDeclared] = useState<Record<string, number | ''>>({})
  const [submitting, setSubmitting] = useState(false)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null)

  const showToast = useCallback((msg: string, ok = true) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ msg, ok })
    toastTimer.current = setTimeout(() => setToast(null), 4000)
  }, [])

  const loadRoster = useCallback(async () => {
    const res = await fetch('/api/gm-roster')
    if (res.status === 401) { router.push('/login'); return }
    setRoster(await res.json())
  }, [router])

  useEffect(() => {
    fetch('/api/shop/state').then(r => r.json()).then(j => {
      if (typeof j.open === 'boolean') setShopOpen(j.open)
      setShopClosesAt(j.closesAt ?? null)
    })
    Promise.all([
      loadRoster(),
      fetch('/api/gm-shop?type=catalog').then(r => r.json()),
    ]).then(([, cat]) => { setCatalog(cat.attributes ?? []); setTiers(cat.surchargeTiers ?? []) })
      .finally(() => setLoading(false))
  }, [loadRoster])

  async function toggleShop() {
    setTogglingShop(true)
    const res = await fetch('/api/shop/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ open: !shopOpen }),
    })
    const json = await res.json()
    setTogglingShop(false)
    if (json.error) { showToast(json.error, false); return }
    setShopOpen(json.open)
    setShopClosesAt(json.closesAt ?? null)
    showToast(json.open ? 'Shop aperto' : 'Shop chiuso')
  }

  async function saveClosesAt(value: string | null) {
    setSavingClosesAt(true)
    // L'input datetime-local è ora locale del browser: la convertiamo in ISO
    const iso = value ? new Date(value).toISOString() : null
    const res = await fetch('/api/shop/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ closesAt: iso }),
    })
    const json = await res.json()
    setSavingClosesAt(false)
    if (json.error) { showToast(json.error, false); return }
    setShopOpen(json.open)
    setShopClosesAt(json.closesAt ?? null)
    setClosesAtInput('')
    showToast(value ? 'Chiusura programmata' : 'Chiusura programmata rimossa')
  }

  const selected = roster?.roster.find(p => p.slug === selectedSlug) ?? null
  const isBadge = attr?.is_badge_upgrade === true

  // Guadagno per fascia: dipende dal valore attuale e dal tipo di attributo
  const gain = useMemo(() => {
    if (!attr || isBadge || fromValue === '') return null
    return calculateGain(Number(fromValue), isPremiumAttribute(attr.attribute_key))
  }, [attr, fromValue, isBadge])

  // Cartellino: costo e blocchi (altezza, livello) dal catalogo 2K27
  const badgeEval = useMemo(() => {
    if (!isBadge || !selected || !badgeName || badgeTier === '') return null
    return evaluateBadgePurchase({
      badgeName,
      currentTier: badgeTier === 'none' ? null : badgeTier,
      heightRaw: selected.height,
    })
  }, [isBadge, selected, badgeName, badgeTier])
  const badgeDef = badgeName ? findBadge(badgeName) : undefined
  const badgeRequired = useMemo(
    () => (badgeDef && badgeEval?.ok ? requirementsForTier(badgeDef, badgeEval.toTier).filter(r => r.min !== null) : []),
    [badgeDef, badgeEval],
  )
  const badgeDeclaration = useMemo(() => {
    if (!badgeDef || !badgeEval?.ok) return null
    const input = Object.entries(declared).filter(([, v]) => v !== '').map(([key, value]) => ({ key, value }))
    return checkDeclaredAttributes(badgeDef, badgeEval.toTier, input)
  }, [badgeDef, badgeEval, declared])
  const heightInches = parseHeightInches(selected?.height)
  const availableBadges = useMemo(
    () => (heightInches === null ? [] : BADGES.filter(b => maxTierForHeight(b, heightInches) !== null)),
    [heightInches],
  )

  // Costo: badge dal catalogo, attributo = base + maggiorazione dal valore attuale
  const previewCost = useMemo(() => {
    if (!attr) return null
    if (isBadge) return badgeEval?.ok ? badgeEval.cost : null
    if (fromValue === '') return null
    return calculateUpgradeCost(attr.base_cost, Number(fromValue), false)
  }, [attr, fromValue, isBadge, badgeEval])

  const alreadyUpgraded = useMemo(
    () => new Set((selected?.upgrades ?? []).filter(u => !u.badge_name).map(u => u.attribute_key)),
    [selected]
  )
  const badgeAlreadyBought = !!badgeEval?.ok && !!selected?.upgrades.some(u => u.badge_name?.toLowerCase() === badgeName.toLowerCase() && u.badge_tier === badgeEval.toTier)
  const remaining = selected ? GM_SHOP_RULES.MAX_UPGRADES_PER_PLAYER_PER_SEASON - selected.upgradeCount : 0

  const visibleAttrs = useMemo(() => catalog.filter(a => a.category === attrTab), [catalog, attrTab])

  const valueOk = isBadge
    ? !!badgeEval?.ok && badgeDeclaration?.ok === true && !badgeAlreadyBought
    : fromValue !== '' && Number.isInteger(Number(fromValue)) && Number(fromValue) >= 0 && Number(fromValue) <= 99 && (gain ?? 0) > 0
  const canAfford = roster && previewCost !== null ? roster.balance >= previewCost : false
  const canBuy = !!selected && !!attr && valueOk && canAfford && shopOpen && remaining > 0 && !submitting

  function resetInputs() {
    setFromValue('')
    setBadgeName('')
    setBadgeTier('')
    setDeclared({})
  }

  function pickPlayer(p: RosterEntry) {
    setSelectedSlug(p.slug)
    setAttr(null)
    resetInputs()
  }

  function pickAttribute(a: GmShopAttribute) {
    setAttr(a)
    resetInputs()
  }

  async function buy() {
    if (!selected || !attr || !canBuy) return
    setSubmitting(true)
    const body = isBadge
      ? {
          action: 'badge',
          playerSlug: selected.slug,
          badgeName,
          currentTier: badgeTier === 'none' ? null : badgeTier,
          declaredAttributes: Object.entries(declared).filter(([, v]) => v !== '').map(([key, value]) => ({ key, value })),
        }
      : { action: 'upgrade', playerSlug: selected.slug, attributeKey: attr.attribute_key, fromValue: Number(fromValue) }

    const res = await fetch('/api/gm-roster', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const json = await res.json()
    setSubmitting(false)
    if (!res.ok) { showToast(json.error ?? 'Errore', false); return }
    showToast(json.newValue != null
      ? `Upgrade confermato: ${json.oldValue} → ${json.newValue} (−${json.gcCost} GC)`
      : `Cartellino confermato: ${json.newTier} (−${json.gcCost} GC)`)
    await loadRoster()
    setAttr(null)
    resetInputs()
  }

  if (loading || !roster) {
    return <div className="min-h-screen flex items-center justify-center" style={{ color: 'var(--text-sec)' }}>Caricamento…</div>
  }

  return (
    <div className="min-h-screen pb-48" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      <header className="sticky top-0 z-10 border-b px-4 py-3 flex items-center justify-between" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
        <button onClick={() => router.push('/dashboard')} className="text-sm" style={{ color: 'var(--text-sec)' }}>← Dashboard</button>
        <h1 className="font-display text-xl font-black tracking-wide" style={{ color: 'var(--gold)' }}>GM SHOP</h1>
        <div className="text-sm font-bold" style={{ color: 'var(--gold)' }}>{roster.balance} GC</div>
      </header>

      {!shopOpen && (
        <div className="px-4 py-3 text-sm text-center" style={{ background: 'rgba(239,68,68,0.12)', color: '#f87171', borderBottom: '1px solid rgba(239,68,68,0.3)' }}>
          Lo shop è chiuso: non puoi fare acquisti al momento.
        </div>
      )}

      {isSuperAdmin && (
        <div className="px-4 py-3 flex items-center justify-center gap-3">
          <span className="text-xs" style={{ color: 'var(--text-sec)' }}>Superadmin · shop {shopOpen ? 'aperto' : 'chiuso'}</span>
          <button
            onClick={toggleShop}
            disabled={togglingShop}
            className="text-xs font-bold px-3 py-1.5 rounded-lg disabled:opacity-50"
            style={{ background: shopOpen ? 'rgba(239,68,68,0.12)' : 'rgba(74,222,128,0.12)', color: shopOpen ? '#f87171' : '#4ade80', border: '1px solid var(--border)' }}
          >
            {togglingShop ? '…' : shopOpen ? 'Chiudi shop' : 'Apri shop'}
          </button>
        </div>
      )}

      {isSuperAdmin && (
        <div className="px-4 pb-3 flex flex-wrap items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-sec)' }}>
          {shopClosesAt ? (
            <>
              <span>Chiusura automatica: {new Date(shopClosesAt).toLocaleString('it-IT')}</span>
              <button onClick={() => saveClosesAt(null)} disabled={savingClosesAt}
                className="font-bold px-2 py-1 rounded-lg disabled:opacity-50"
                style={{ background: 'var(--surface2)', color: 'var(--text-sec)', border: '1px solid var(--border)' }}>
                Rimuovi
              </button>
            </>
          ) : (
            <>
              <span>Chiusura automatica:</span>
              <input type="datetime-local" value={closesAtInput} onChange={e => setClosesAtInput(e.target.value)}
                className="px-2 py-1 rounded-lg"
                style={{ background: 'var(--surface2)', color: 'var(--text)', border: '1px solid var(--border)' }} />
              <button onClick={() => saveClosesAt(closesAtInput)} disabled={!closesAtInput || savingClosesAt}
                className="font-bold px-2 py-1 rounded-lg disabled:opacity-50"
                style={{ background: 'var(--gold-bg)', color: 'var(--gold)', border: '1px solid var(--gold-dim)' }}>
                Programma
              </button>
            </>
          )}
        </div>
      )}

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-8">
        {/* Partite e traguardo GC */}
        <GamesProgress gamesPlayed={roster.gamesPlayed} />
        <PriceList attributes={catalog} tiers={tiers} />
        {toast && (
          <div className="rounded-lg px-4 py-3 text-sm" style={{
            background: toast.ok ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
            border: `1px solid ${toast.ok ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`,
            color: toast.ok ? '#4ade80' : '#f87171',
          }}>{toast.msg}</div>
        )}

        {/* 1. Giocatore */}
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold tracking-wide">1. Giocatore</h2>
          {roster.roster.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--text-sec)' }}>Il tuo roster è vuoto. Aggiungi giocatori dalla pagina Il mio roster.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {roster.roster.map(p => {
                const on = selected?.slug === p.slug
                return (
                  <button
                    key={p.slug}
                    onClick={() => pickPlayer(p)}
                    className="rounded-xl p-3 flex items-center gap-3 text-left"
                    style={{ background: on ? 'var(--gold-bg2)' : 'var(--surface)', border: `1px solid ${on ? 'var(--gold)' : 'var(--border)'}` }}
                  >
                    <span className="font-display text-xl font-black w-10" style={{ color: ovrColor(p.overall) }}>{p.overall}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold truncate">{p.name}</span>
                      <span className="block text-xs" style={{ color: 'var(--text-sec)' }}>{p.upgradeCount}/{GM_SHOP_RULES.MAX_UPGRADES_PER_PLAYER_PER_SEASON} upgrade</span>
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </section>

        {/* 2. Attributo */}
        {selected && (
          <section className="space-y-3">
            <h2 className="font-display text-base font-bold tracking-wide">2. Attributo <span className="text-xs font-normal" style={{ color: 'var(--text-sec)' }}>· upgrade rimanenti: {remaining}</span></h2>
            <div className="flex gap-2 overflow-x-auto">
              {CATEGORIES.map(c => (
                <button
                  key={c}
                  onClick={() => setAttrTab(c)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap"
                  style={{ background: attrTab === c ? 'var(--gold)' : 'var(--surface)', color: attrTab === c ? '#000' : 'var(--text-sec)', border: '1px solid var(--border)' }}
                >{c}</button>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {visibleAttrs.map(a => {
                const done = alreadyUpgraded.has(a.attribute_key)
                const on = attr?.attribute_key === a.attribute_key
                return (
                  <button
                    key={a.attribute_key}
                    disabled={done || remaining <= 0}
                    onClick={() => pickAttribute(a)}
                    className={`rounded-lg p-3 flex justify-between items-center text-left ${done ? 'cursor-not-allowed' : ''}`}
                    style={{
                      background: done ? 'var(--surface2)' : on ? 'var(--gold-bg2)' : 'var(--surface)',
                      border: `1px solid ${on ? 'var(--gold)' : 'var(--border)'}`,
                      opacity: done ? 0.4 : remaining <= 0 ? 0.5 : 1,
                      filter: done ? 'grayscale(100%)' : 'none',
                    }}
                  >
                    <span className="text-sm" style={{ color: done ? 'var(--text-dim)' : 'var(--text)' }}>{a.label_it}</span>
                    <span className="text-xs font-bold" style={{ color: done ? 'var(--text-dim)' : 'var(--gold)' }}>{done ? 'GIÀ POTENZIATO' : a.is_badge_upgrade ? 'da 10 GC' : `${a.base_cost} GC${isPremiumAttribute(a.attribute_key) ? ' · premium' : ''}`}</span>
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {/* 3. Valore / cartellino */}
        {selected && attr && (
          <section className="space-y-3">
            <h2 className="font-display text-base font-bold tracking-wide">3. {isBadge ? 'Cartellino' : 'Valore attuale'}</h2>
            {isBadge ? (
              <BadgeStep
                heightKnown={heightInches !== null}
                available={availableBadges.map(b => b.name)}
                badgeName={badgeName}
                setBadgeName={n => { setBadgeName(n); setBadgeTier(''); setDeclared({}) }}
                badgeTier={badgeTier}
                setBadgeTier={t => { setBadgeTier(t); setDeclared({}) }}
                evaluation={badgeEval}
                alreadyBought={badgeAlreadyBought}
                required={badgeRequired}
                declared={declared}
                setDeclared={setDeclared}
                declarationError={badgeDeclaration && !badgeDeclaration.ok ? badgeDeclaration.error : null}
              />
            ) : (
              <>
                <p className="text-xs" style={{ color: 'var(--text-sec)' }}>
                  Scrivi il valore attuale che vedi sulla play. Il guadagno dipende dal valore: +3 fino a 59, +2 da 60 a 74, +1 da 75
                  {attr && isPremiumAttribute(attr.attribute_key) ? ' (attributo premium: massimo +2)' : ''}.
                </p>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={fromValue}
                    onChange={e => setFromValue(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="Valore attuale"
                    className="w-28 rounded-lg px-3 py-2 text-sm font-bold"
                    style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }}
                  />
                  <span className="text-sm" style={{ color: 'var(--text-sec)' }}>
                    → {fromValue === '' || gain === null ? '—' : `${Number(fromValue) + gain} (+${gain})`}
                  </span>
                </div>
              </>
            )}
          </section>
        )}
      </main>

      {/* Riepilogo e acquisto, sempre visibili in basso */}
      <div className="fixed bottom-0 inset-x-0 border-t px-4 py-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
        <div className="max-w-3xl mx-auto flex items-center gap-4">
          <div className="flex-1 min-w-0 text-sm">
            {selected && attr ? (
              <>
                <div className="truncate font-semibold">{selected.name} · {attr.label_it}{!isBadge && fromValue !== '' && gain ? ` ${fromValue}→${Number(fromValue) + gain}` : ''}{isBadge && badgeEval?.ok ? ` · ${badgeName} → ${badgeEval.toTier}` : ''}</div>
                <div className="text-xs" style={{ color: 'var(--text-sec)' }}>
                  Costo <span className="font-bold" style={{ color: canAfford ? 'var(--gold)' : '#f87171' }}>{previewCost ?? '—'} GC</span>
                  {' · '}saldo dopo {previewCost !== null ? roster.balance - previewCost : roster.balance} GC
                </div>
              </>
            ) : (
              <div className="text-xs" style={{ color: 'var(--text-sec)' }}>Scegli un giocatore e un attributo</div>
            )}
          </div>
          <button
            onClick={buy}
            disabled={!canBuy}
            className="font-display font-black tracking-wide px-5 py-3 rounded-xl disabled:opacity-40"
            style={{ background: 'var(--gold)', color: '#000' }}
          >
            {submitting ? 'Invio…' : 'Acquista'}
          </button>
        </div>
        {selected && attr && !canAfford && previewCost !== null && (
          <div className="max-w-3xl mx-auto text-xs mt-2" style={{ color: '#f87171' }}>GC insufficienti: ti servono {previewCost} GC.</div>
        )}
      </div>
    </div>
  )
}

interface BadgeStepProps {
  heightKnown: boolean
  available: string[]
  badgeName: string
  setBadgeName: (n: string) => void
  badgeTier: '' | 'none' | BadgeTier
  setBadgeTier: (t: '' | 'none' | BadgeTier) => void
  evaluation: ReturnType<typeof evaluateBadgePurchase> | null
  alreadyBought: boolean
  required: { attribute: string; key: string; min: number | null }[]
  declared: Record<string, number | ''>
  setDeclared: (d: Record<string, number | ''>) => void
  declarationError: string | null
}

const fieldStyle = { background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }

// Cartellini NBA 2K27: catalogo filtrato per altezza, livello attuale dichiarato dal GM,
// attributi dichiarati a mano (gli admin li controllano).
function BadgeStep(p: BadgeStepProps) {
  if (!p.heightKnown) {
    return <p className="text-sm" style={{ color: '#f87171' }}>Questo giocatore non ha l&apos;altezza: chiedi a un admin di inserirla prima di comprare cartellini.</p>
  }
  return (
    <div className="space-y-3">
      <select value={p.badgeName} onChange={e => p.setBadgeName(e.target.value)} className="w-full rounded-lg px-3 py-2 text-sm" style={fieldStyle}>
        <option value="">Scegli il cartellino…</option>
        {p.available.map(n => <option key={n} value={n}>{n}</option>)}
      </select>
      {p.badgeName && (
        <select value={p.badgeTier} onChange={e => p.setBadgeTier(e.target.value as '' | 'none' | BadgeTier)} className="w-full rounded-lg px-3 py-2 text-sm" style={fieldStyle}>
          <option value="">Livello attuale sulla play…</option>
          <option value="none">Non ce l&apos;ha (sblocco a Bronzo)</option>
          {BADGE_TIERS_2K27.filter(t => t !== 'Hall of Fame').map(t => <option key={t} value={t}>{t}</option>)}
          <option value="Hall of Fame">Hall of Fame</option>
        </select>
      )}
      {p.alreadyBought && <p className="text-xs" style={{ color: '#f87171' }}>Hai già comprato questo livello del cartellino questa stagione.</p>}
      {p.evaluation && !p.evaluation.ok && <p className="text-xs" style={{ color: '#f87171' }}>{p.evaluation.error}</p>}
      {p.evaluation?.ok && (
        <>
          <p className="text-xs" style={{ color: 'var(--text-sec)' }}>
            {p.evaluation.fromTier ?? 'Sblocco'} → <strong>{p.evaluation.toTier}</strong> · {p.evaluation.cost} GC
          </p>
          <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
            Scrivi gli attributi attuali richiesti per {p.evaluation.toTier}. Li controllano gli admin.
          </p>
          <div className="flex flex-wrap gap-3">
            {p.required.map(r => (
              <label key={r.key} className="text-xs" style={{ color: 'var(--text-sec)' }}>
                {r.attribute} (min {r.min})
                <input
                  type="number" min={0} max={99}
                  value={p.declared[r.key] ?? ''}
                  onChange={e => p.setDeclared({ ...p.declared, [r.key]: e.target.value === '' ? '' : Number(e.target.value) })}
                  className="block w-24 mt-1 rounded-lg px-3 py-2 text-sm font-bold" style={fieldStyle}
                />
              </label>
            ))}
          </div>
          {p.declarationError && Object.values(p.declared).some(v => v !== '') && (
            <p className="text-xs" style={{ color: '#f87171' }}>{p.declarationError}</p>
          )}
        </>
      )}
    </div>
  )
}

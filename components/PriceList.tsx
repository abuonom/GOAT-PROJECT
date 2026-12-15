'use client'

import { useState } from 'react'
import type { GmShopAttribute } from '@/types/league'
import { BADGE_LEVEL_UP_COST, BADGE_UNLOCK_COST, GM_SHOP_RULES, isPremiumAttribute } from '@/lib/gm-shop/rules'

// Listino del GM Shop: costo base di ogni attributo e maggiorazione per fascia di valore.
// Legge gli stessi dati che usa il server (gm_shop_attributes e gc_surcharge_tiers); le fasce di guadagno vengono da lib/gm-shop/rules.ts.

interface Tier { min_value: number; max_value: number | null; extra_gc: number }

interface Props {
  attributes: GmShopAttribute[]
  tiers: Tier[]
}

function tierLabel(t: Tier) {
  return t.max_value === null ? `${t.min_value}+` : `${t.min_value}–${t.max_value}`
}

export default function PriceList({ attributes, tiers }: Props) {
  const [open, setOpen] = useState(false)

  const byCategory = attributes
    .filter(a => !a.is_badge_upgrade)
    .reduce<Record<string, GmShopAttribute[]>>((acc, a) => {
      ;(acc[a.category] ??= []).push(a)
      return acc
    }, {})

  const badge = attributes.find(a => a.is_badge_upgrade)

  return (
    <section className="space-y-3">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full rounded-xl px-4 py-3 text-sm font-bold text-left flex justify-between items-center"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }}
      >
        <span>Listino prezzi</span>
        <span style={{ color: 'var(--gold)' }}>{open ? 'Chiudi' : 'Vedi quanto costa'}</span>
      </button>

      {open && (
        <div className="rounded-xl p-4 space-y-5" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div className="space-y-2">
            <div className="text-xs font-bold tracking-widest" style={{ color: 'var(--text-sec)' }}>COSTO BASE PER UPGRADE</div>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
              Il guadagno dipende dal valore di partenza: +3 fino a 59, +2 da 60 a 74, +1 da 75 (mai oltre 99). Gli attributi premium
              guadagnano al massimo +2. Massimo {GM_SHOP_RULES.MAX_UPGRADES_PER_PLAYER_PER_SEASON} upgrade a giocatore a stagione, cartellini compresi.
            </p>
            {Object.entries(byCategory).map(([cat, list]) => (
              <div key={cat}>
                <div className="text-[11px] font-bold mt-2" style={{ color: 'var(--gold)' }}>{cat.toUpperCase()}</div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-1">
                  {list.map(a => (
                    <div key={a.attribute_key} className="flex justify-between text-sm">
                      <span style={{ color: 'var(--text)' }}>{a.label_it}{isPremiumAttribute(a.attribute_key) ? ' ★' : ''}</span>
                      <span className="font-bold" style={{ color: 'var(--gold)' }}>{a.base_cost} GC</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold tracking-widest" style={{ color: 'var(--text-sec)' }}>MAGGIORAZIONE PER VALORE ATTUALE</div>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Si aggiunge al costo base, in base al valore che il giocatore ha prima dell&apos;upgrade.</p>
            <div className="grid grid-cols-2 gap-2">
              {tiers.map(t => (
                <div key={tierLabel(t)} className="flex justify-between text-sm rounded-lg px-3 py-2" style={{ background: 'var(--surface2)' }}>
                  <span>Valore {tierLabel(t)}</span>
                  <span className="font-bold" style={{ color: t.extra_gc > 0 ? 'var(--gold)' : 'var(--text-sec)' }}>
                    {t.extra_gc > 0 ? `+${t.extra_gc} GC` : 'nessuna'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {badge && (
            <div className="space-y-1 text-sm">
              <div className="text-xs font-bold tracking-widest" style={{ color: 'var(--text-sec)' }}>CARTELLINI (PREZZO FISSO)</div>
              <div className="flex justify-between"><span>Sblocco (Bronze)</span><span className="font-bold" style={{ color: 'var(--gold)' }}>{BADGE_UNLOCK_COST} GC</span></div>
              <div className="flex justify-between"><span>Bronze → Silver</span><span className="font-bold" style={{ color: 'var(--gold)' }}>{BADGE_LEVEL_UP_COST.Bronze} GC</span></div>
              <div className="flex justify-between"><span>Silver → Gold</span><span className="font-bold" style={{ color: 'var(--gold)' }}>{BADGE_LEVEL_UP_COST.Silver} GC</span></div>
              <div className="flex justify-between"><span>Gold → Hall of Fame</span><span className="font-bold" style={{ color: 'var(--gold)' }}>{BADGE_LEVEL_UP_COST.Gold} GC</span></div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

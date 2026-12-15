import { describe, expect, it } from 'vitest'

// shop-state importa il client Supabase: si mocka per testare solo computeShopOpen
import { vi } from 'vitest'
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createAdminClient: vi.fn() }))

import { computeShopOpen } from './shop-state'

describe('computeShopOpen', () => {
  const now = Date.parse('2026-12-15T12:00:00Z')

  it('è chiuso se chiuso a mano', () => {
    expect(computeShopOpen(false, null, now)).toBe(false)
  })

  it('è aperto se aperto e senza chiusura programmata', () => {
    expect(computeShopOpen(true, null, now)).toBe(true)
  })

  it('si chiude dopo la data programmata', () => {
    expect(computeShopOpen(true, '2026-12-15T11:00:00Z', now)).toBe(false)
    expect(computeShopOpen(true, '2026-12-15T13:00:00Z', now)).toBe(true)
  })

  it('è chiuso se la data di chiusura è illeggibile', () => {
    expect(computeShopOpen(true, 'non-una-data', now)).toBe(false)
  })
})

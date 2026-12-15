import { NextRequest, NextResponse } from 'next/server'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { isShopOpen } from '@/lib/league/shop-state'
import { BADGE_ATTRIBUTE_KEY, calculateGain, GM_SHOP_RULES, isPremiumAttribute } from '@/lib/gm-shop/rules'
import { checkDeclaredAttributes, evaluateBadgePurchase, findBadge, isBadgeTier, type DeclaredAttribute } from '@/lib/gm-shop/badges'

// Il roster del GM è quello di roster_memberships (la stessa pagina /roster).
// GET  → roster della franchigia + upgrade fatti + saldo GC
// POST { action: 'upgrade', playerSlug, attributeKey, fromValue }
//      → il server calcola il guadagno per fascia; costo dalla funzione DB calculate_upgrade_cost
// POST { action: 'badge', playerSlug, badgeName, currentTier, declaredAttributes }
//      → sblocco (currentTier null) o salita di livello; blocco per altezza e soglie dichiarate

type Ctx = { userId: string; seasonId: string; franchiseId: string }

async function getContext(): Promise<{ ctx?: Ctx; error?: string; status?: number }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Non autenticato', status: 401 }

  const { data: season } = await supabase
    .from('seasons')
    .select('id')
    .eq('status', 'active')
    .single()
  if (!season) return { error: 'Nessuna stagione attiva', status: 400 }

  const { data: member } = await supabase
    .from('league_members')
    .select('franchise_id')
    .eq('user_id', user.id)
    .eq('season_id', season.id)
    .single()
  if (!member) return { error: 'Non sei assegnato a una franchigia questa stagione', status: 400 }

  return { ctx: { userId: user.id, seasonId: season.id, franchiseId: member.franchise_id } }
}

export async function GET() {
  const { ctx, error, status } = await getContext()
  if (!ctx) return NextResponse.json({ error }, { status })

  const supabase = await createClient()
  const admin = createAdminClient()

  const { data: memberships } = await admin
    .from('roster_memberships')
    .select('player_slug, status')
    .eq('franchise_id', ctx.franchiseId)
    .eq('season_id', ctx.seasonId)
    .neq('status', 'released')

  const slugs = (memberships ?? []).map((m: { player_slug: string }) => m.player_slug)

  const { data: playerRows } = slugs.length
    ? await admin.from('players').select('slug, data').in('slug', slugs)
    : { data: [] as { slug: string; data: Record<string, unknown> }[] }

  const { data: upgrades } = await admin
    .from('gm_shop_upgrades')
    .select('player_slug, attribute_key, old_value, new_value, gc_cost, badge_name')
    .eq('season_id', ctx.seasonId)
    .eq('user_id', ctx.userId)

  const { data: balance } = await supabase.rpc('get_gc_balance', {
    p_user_id: ctx.userId,
    p_season_id: ctx.seasonId,
  })

  const playerMap = new Map<string, { name: string; overall: number; positions: string[]; height: string | null }>()
  for (const r of (playerRows ?? []) as { slug: string; data: Record<string, unknown> }[]) {
    const d = r.data as { name?: string; overall?: number; positions?: string[]; height?: string }
    playerMap.set(r.slug, {
      name: d.name ?? r.slug,
      overall: Number(d.overall ?? 0),
      positions: Array.isArray(d.positions) ? d.positions : [],
      height: typeof d.height === 'string' ? d.height : null,
    })
  }

  const roster = (memberships ?? []).map((m: { player_slug: string; status: string }) => {
    const p = playerMap.get(m.player_slug)
    const playerUpgrades = (upgrades ?? []).filter(
      (u: { player_slug: string }) => u.player_slug === m.player_slug
    )
    return {
      slug: m.player_slug,
      status: m.status,
      name: p?.name ?? m.player_slug,
      overall: p?.overall ?? 0,
      positions: p?.positions ?? [],
      height: p?.height ?? null,
      upgrades: playerUpgrades,
      upgradeCount: playerUpgrades.length,
    }
  })

  // Partite della franchigia: servono per il contatore dei traguardi GC nel GM Shop
  const { data: games } = await supabase
    .from('franchise_season_games')
    .select('games_played')
    .eq('franchise_id', ctx.franchiseId)
    .eq('season_id', ctx.seasonId)
    .maybeSingle()

  return NextResponse.json({ roster, balance: balance ?? 0, gamesPlayed: games?.games_played ?? 0 })
}

export async function POST(req: NextRequest) {
  const { ctx, error, status } = await getContext()
  if (!ctx) return NextResponse.json({ error }, { status })

  // Shop chiuso dal superadmin: nessun acquisto, nessun addebito
  if (!(await isShopOpen())) {
    return NextResponse.json({ error: 'Lo shop è chiuso al momento' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Richiesta non valida' }, { status: 400 })
  }
  const isBadge = body.action === 'badge'
  if (body.action !== 'upgrade' && !isBadge) {
    return NextResponse.json({ error: 'Azione non valida' }, { status: 400 })
  }

  const { playerSlug, fromValue, badgeName, currentTier, declaredAttributes } = body
  const attributeKey: unknown = isBadge ? BADGE_ATTRIBUTE_KEY : body.attributeKey
  if (typeof playerSlug !== 'string' || typeof attributeKey !== 'string' || !playerSlug || !attributeKey) {
    return NextResponse.json({ error: 'playerSlug e attributeKey obbligatori' }, { status: 400 })
  }

  const supabase = await createClient()
  const admin = createAdminClient()

  // Il giocatore deve essere nel roster della franchigia (roster_memberships)
  const { data: roster } = await admin
    .from('roster_memberships')
    .select('id')
    .eq('franchise_id', ctx.franchiseId)
    .eq('season_id', ctx.seasonId)
    .eq('player_slug', playerSlug)
    .neq('status', 'released')
    .maybeSingle()
  if (!roster) return NextResponse.json({ error: 'Giocatore non nel tuo roster' }, { status: 400 })

  const purchase = isBadge
    ? await prepareBadgePurchase(admin, { playerSlug, badgeName, currentTier, declaredAttributes })
    : await prepareAttributePurchase(admin, supabase, { attributeKey, fromValue })
  if ('error' in purchase) return NextResponse.json({ error: purchase.error }, { status: 400 })

  const { gcCost } = purchase
  const { data: balance } = await supabase.rpc('get_gc_balance', {
    p_user_id: ctx.userId,
    p_season_id: ctx.seasonId,
  })
  if ((balance ?? 0) < gcCost) {
    return NextResponse.json({ error: `GC insufficienti: hai ${balance ?? 0} GC, servono ${gcCost} GC` }, { status: 400 })
  }

  const { data: tx, error: txErr } = await admin
    .from('gm_shop_transactions')
    .insert({
      season_id: ctx.seasonId,
      user_id: ctx.userId,
      franchise_id: ctx.franchiseId,
      player_slug: playerSlug,
      attribute_key: attributeKey,
      old_value: purchase.oldValue,
      new_value: purchase.newValue,
      gc_cost: gcCost,
      badge_name: purchase.badgeName,
      old_tier: purchase.oldTier,
      new_tier: purchase.newTier,
      declared_attributes: purchase.declared,
    })
    .select('id')
    .single()
  if (txErr) return NextResponse.json({ error: txErr.message }, { status: 400 })

  const { error: upErr } = await admin.from('gm_shop_upgrades').insert({
    transaction_id: tx.id,
    season_id: ctx.seasonId,
    user_id: ctx.userId,
    player_slug: playerSlug,
    attribute_key: attributeKey,
    old_value: purchase.oldValue,
    new_value: purchase.newValue,
    gc_cost: gcCost,
    badge_name: purchase.badgeName,
  })
  if (upErr) {
    await admin.from('gm_shop_transactions').delete().eq('id', tx.id)
    if (upErr.message.includes('2/2') || upErr.message.includes('Limite')) {
      return NextResponse.json({ error: `Limite raggiunto: questo giocatore ha già ${GM_SHOP_RULES.MAX_UPGRADES_PER_PLAYER_PER_SEASON} upgrade questa stagione` }, { status: 400 })
    }
    if (upErr.code === '23505') {
      return NextResponse.json({ error: isBadge ? 'Cartellino già potenziato questa stagione' : 'Attributo già potenziato questa stagione' }, { status: 400 })
    }
    return NextResponse.json({ error: upErr.message }, { status: 400 })
  }

  const { error: ledgerErr } = await admin.from('gm_credit_ledger').insert({
    season_id: ctx.seasonId,
    user_id: ctx.userId,
    amount: -gcCost,
    type: 'spent',
    reference_id: tx.id,
    note: purchase.note(playerSlug),
    created_by: ctx.userId,
  })
  if (ledgerErr) {
    await admin.from('gm_shop_upgrades').delete().eq('transaction_id', tx.id)
    await admin.from('gm_shop_transactions').delete().eq('id', tx.id)
    return NextResponse.json({ error: ledgerErr.message }, { status: 400 })
  }

  return NextResponse.json({ ok: true, gcCost, oldValue: purchase.oldValue, newValue: purchase.newValue, newTier: purchase.newTier })
}

type AdminClient = ReturnType<typeof createAdminClient>
type UserClient = Awaited<ReturnType<typeof createClient>>

interface PreparedPurchase {
  gcCost: number
  oldValue: number | null
  newValue: number | null
  badgeName: string | null
  oldTier: string | null
  newTier: string | null
  declared: DeclaredAttribute[] | null
  note: (playerSlug: string) => string
}

// Upgrade di attributo: il valore attuale lo scrive il GM, il guadagno e il nuovo valore li decide il server.
async function prepareAttributePurchase(
  admin: AdminClient,
  supabase: UserClient,
  input: { attributeKey: string; fromValue: unknown },
): Promise<PreparedPurchase | { error: string }> {
  const { attributeKey, fromValue } = input
  if (typeof fromValue !== 'number' || !Number.isInteger(fromValue) || fromValue < 0 || fromValue > GM_SHOP_RULES.MAX_ATTRIBUTE_VALUE) {
    return { error: 'Valore di partenza non valido' }
  }
  if (attributeKey === BADGE_ATTRIBUTE_KEY) return { error: 'Attributo non acquistabile' }

  const { data: attr } = await admin
    .from('gm_shop_attributes')
    .select('attribute_key')
    .eq('attribute_key', attributeKey)
    .eq('active', true)
    .single()
  if (!attr) return { error: 'Attributo non acquistabile' }

  const gain = calculateGain(fromValue, isPremiumAttribute(attributeKey))
  if (gain <= 0) return { error: 'Attributo già a 99: non può salire' }
  const newValue = fromValue + gain

  const { data: gcCost, error: costErr } = await supabase.rpc('calculate_upgrade_cost', {
    p_attribute_key: attributeKey,
    p_current_value: fromValue,
  })
  if (costErr) return { error: costErr.message }
  if (!gcCost) return { error: 'Impossibile calcolare il costo' }

  return {
    gcCost,
    oldValue: fromValue,
    newValue,
    badgeName: null,
    oldTier: null,
    newTier: null,
    declared: null,
    note: slug => `GM Shop: ${attributeKey} su ${slug} (${fromValue}→${newValue})`,
  }
}

// Cartellino: sblocco (Bronzo) o salita di un livello. Il livello attuale e gli attributi li dichiara il GM;
// il server blocca per altezza (dal giocatore) e per soglie dichiarate, gli admin controllano dopo.
async function prepareBadgePurchase(
  admin: AdminClient,
  input: { playerSlug: string; badgeName: unknown; currentTier: unknown; declaredAttributes: unknown },
): Promise<PreparedPurchase | { error: string }> {
  const { playerSlug, badgeName, currentTier, declaredAttributes } = input
  if (typeof badgeName !== 'string' || !findBadge(badgeName)) {
    return { error: 'Scegli un cartellino presente in NBA 2K27' }
  }
  if (currentTier !== null && currentTier !== undefined && !isBadgeTier(currentTier)) {
    return { error: 'Livello attuale del cartellino non valido' }
  }
  const fromTier = isBadgeTier(currentTier) ? currentTier : null

  const { data: player } = await admin.from('players').select('data').eq('slug', playerSlug).single()
  const heightRaw = (player?.data as { height?: unknown } | undefined)?.height

  const evaluation = evaluateBadgePurchase({ badgeName, currentTier: fromTier, heightRaw })
  if (!evaluation.ok) return { error: evaluation.error }

  const badge = findBadge(badgeName)!
  const declaration = checkDeclaredAttributes(badge, evaluation.toTier, declaredAttributes)
  if (!declaration.ok) return { error: declaration.error }

  return {
    gcCost: evaluation.cost,
    oldValue: null,
    newValue: null,
    badgeName: badge.name,
    oldTier: evaluation.fromTier,
    newTier: evaluation.toTier,
    declared: declaration.declared,
    note: slug => `GM Shop: badge "${badge.name}" ${evaluation.fromTier ?? 'sblocco'}→${evaluation.toTier} su ${slug}`,
  }
}

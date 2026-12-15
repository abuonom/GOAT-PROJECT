# GM Shop — Regole e Implementazione

Fonte normativa: `GM_SHOP_Definitivo_2K27_Attributo_Unico.xlsx`

## Listino attributi (stagione 2K27)

| Attributo | Chiave DB | GC base | Categoria |
|---|---|---|---|
| Tiro libero | freeThrow | 2 | Tiro |
| Tiro dalla media | midRangeShot | 4 | Tiro |
| Tiro da 3 | threePointShot | 5 | Tiro |
| IQ offensivo | shotIQ | 3 | Tiro |
| Consistenza offensiva | offensiveConsistency | 3 | Tiro |
| Layup | drivingLayup | 4 | Finishing |
| Schiacciata in movimento | drivingDunk | 6 | Finishing |
| Schiacciata da fermo | standingDunk | 5 | Finishing |
| Mani | hands | 3 | Finishing |
| Controllo palla | ballHandle | 5 | Playmaking |
| Velocità con palla | speedWithBall | 5 | Playmaking |
| Precisione passaggi | passAccuracy | 4 | Playmaking |
| Percezione passaggi | passPerception | 5 | Playmaking |
| Difesa perimetrale | perimeterDefense | 5 | Difesa |
| Difesa interna | interiorDefense | 4 | Difesa |
| Rubata | steal | 6 | Difesa |
| Stoppata | block | 5 | Difesa |
| Rimbalzo difensivo | defensiveRebound | 4 | Difesa |
| IQ difensivo | helpDefenseIQ | 4 | Difesa |
| Consistenza difensiva | defensiveConsistency | 4 | Difesa |
| Rimbalzo offensivo | offensiveRebound | 4 | Atletismo |
| Velocità | speed | 5 | Atletismo |
| Forza | strength | 4 | Atletismo |
| Verticale | vertical | 4 | Atletismo |
| Resistenza | stamina | 3 | Atletismo |
| Agilità | agility | 5 | Atletismo |
| Tiro da vicino | closeShot | 4 | Tiro |
| Controllo post | postControl | 4 | Finishing |
| Cartellini (sblocco e livelli) | badge_bronze_silver | vedi sotto | Badge |

L'attributo `Accelerazione` resta escluso dal listino.

## Guadagno per upgrade (rework 2K27)

Il guadagno NON è più fisso +1: dipende dal valore PRIMA dell'upgrade e il nuovo valore lo calcola il server
(`lib/gm-shop/rules.ts`, `calculateGain`). Mai oltre 99. Il valore attuale lo scrive sempre a mano il GM.

| Valore di partenza | Attributo normale | Attributo premium |
|---|---|---|
| ≤ 59 | +3 | +2 |
| 60–74 | +2 | +2 |
| 75–99 | +1 | +1 |

Attributi **premium** (14, tetto +2): threePointShot, drivingDunk, standingDunk, ballHandle, speedWithBall,
passPerception, perimeterDefense, interiorDefense, steal, block, defensiveRebound, offensiveRebound, speed, agility.
Tutti gli altri sono normali.

## Maggiorazione progressiva

Basata sul valore dell'attributo **PRIMA** dell'upgrade:

| Fascia | Maggiorazione |
|---|---|
| 0–84 | +0 GC (prezzo base) |
| 85–87 | +2 GC |
| 88–90 | +4 GC |
| 91–93 | +6 GC |
| 94+ | +8 GC |

Il prezzo è fisso per upgrade (non dipende dal guadagno).

## Cartellini (NBA 2K27: 4 livelli, niente Legend)

Catalogo e soglie in `lib/gm-shop/badge-requirements-2k27.json` (53 cartellini, fonte di terzi da verificare in gioco).
Nessuna maggiorazione progressiva.

| Acquisto | Costo |
|---|---|
| Sblocco (cartellino che il giocatore non ha → Bronze) | 10 GC |
| Bronze → Silver | 10 GC |
| Silver → Gold | 15 GC |
| Gold → Hall of Fame | 25 GC |

- Un livello alla volta. Il GM indica a mano cartellino, livello attuale e gli attributi richiesti.
- Il server blocca se l'altezza del giocatore (`players.data.height`) non consente il livello (tabella in JSON).
- Gli attributi dichiarati (AND/OR secondo il cartellino) vengono salvati in `gm_shop_transactions.declared_attributes` e mostrati agli admin per il controllo.
- Per questo i nuovi giocatori (rookie) devono avere altezza e peso.

## Regole business

1. **Max 2 upgrade per giocatore per stagione** — enforced da trigger DB (`check_upgrade_limit`)
2. **Ogni attributo: max 1 volta per stagione** per giocatore. Un cartellino può salire di più livelli nella stessa stagione (es. Bronze poi Silver), ma ogni livello è un upgrade a sé — enforced da UNIQUE INDEX `gm_shop_upgrades_once_per_season` (season, user, player, attribute_key, badge_name, badge_tier)
3. **Ogni acquisto di cartellino** (sblocco o livello) = 1 upgrade (conta nel conteggio 2/2)
4. **GC non possono essere negativi** — enforced da trigger `check_gc_balance`
5. **Carry-over massimo 5 GC** a fine stagione — enforced da `transition_season()` RPC

## GM Credits per partite

Tabella lookup (step function, non interpolazione):

| Partite | GC stagionali totali |
|---|---|
| < 5 | 0 |
| 5–9 | 1 |
| 10–19 | 2 |
| 20–29 | 4 |
| 30–39 | 6 |
| 40–49 | 9 |
| 50–59 | 12 |
| 60–69 | 16 |
| 70–81 | 20 |
| 82 | 25 |

Formula bilancio: `GC disponibili = GC_maturati + GC_carry_over - GC_spesi + GC_adjustment`

## Architettura regole

```
lib/gm-shop/rules.ts, badges.ts → regole (guadagno, prezzi cartellini, altezza); il server le riapplica
   ↕
app/api/gm-roster/      → POST acquisto: valida e chiama la RPC atomica gm_shop_purchase
   ↕
Supabase DB             → constraint, trigger, RPC (fonte di verità)
```

NON duplicare le regole fuori da questi tre livelli.

## Flusso transazione atomica (FASE 6)

```
1. Verifica auth
2. Verifica ruolo (gm)
3. Verifica stagione attiva
4. Verifica proprietà giocatore (roster_memberships)
5. Verifica upgrade count < 2 (gm_shop_upgrades)
6. Verifica attributo non già upgradato (UNIQUE constraint)
7. Valore attuale scritto dal GM (0–99); il server calcola guadagno e nuovo valore (cartellini: altezza + soglie dichiarate)
8. calculate_upgrade_cost(attribute_key, current_value) / prezzo fisso cartellino
9. Verifica GC disponibili >= costo
10. BEGIN TRANSACTION
    a. INSERT gm_shop_transactions
    b. INSERT gm_shop_upgrades
    c. INSERT gm_credit_ledger (amount negativo)
    d. INSERT audit_log
COMMIT
```

L'acquisto (saldo, limite 2, transazione, upgrade, addebito) e l'annullamento admin con rimborso sono funzioni SQL atomiche
(`gm_shop_purchase`, `gm_shop_cancel_transaction`, migration 039): un blocco per GM e stagione evita doppi acquisti paralleli,
e un rimborso per transazione evita i doppi rimborsi. Se uno step fallisce: ROLLBACK completo, nessun dato modificato.

## Altezza e peso

L'altezza decide il livello massimo dei cartellini. Si inserisce alla creazione di un rookie; dopo la modifica solo un admin,
da Dashboard → ALTEZZA E PESO (`/admin/physical`, API `/api/admin/player-physical`).

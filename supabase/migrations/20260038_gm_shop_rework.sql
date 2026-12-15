-- GM Shop rework (NBA 2K27)
--  * guadagno per fascia (+3/+2/+1) invece del fisso +1, calcolato dal server
--  * nuovi attributi: closeShot, postControl
--  * limite 2 upgrade per giocatore a stagione (era 3)
--  * cartellini: sblocco Bronzo, 4 livelli, più cartellini per giocatore nella stessa stagione
--
-- Da eseguire UNA volta (npm run db:push oppure SQL editor di Supabase).

-- 1. Fasce di guadagno e attributi premium vivono in lib/gm-shop/rules.ts (unica fonte);
--    il prezzo resta calcolato da calculate_upgrade_cost (invariata).

-- 2. Nuovi attributi nel listino (4 GC base) --------------------------------
INSERT INTO gm_shop_attributes (attribute_key, label_it, base_cost, category, is_badge_upgrade, sort_order)
VALUES
  ('closeShot',   'Tiro da vicino',  4, 'Tiro',      false, 55),
  ('postControl', 'Controllo post',  4, 'Finishing', false, 95)
ON CONFLICT (attribute_key) DO NOTHING;

-- La voce cartellino ora copre sblocco e tutti i livelli (prezzi nel codice: 10/10/15/25)
UPDATE gm_shop_attributes
SET label_it = 'Cartellino (sblocco e livelli)'
WHERE attribute_key = 'badge_bronze_silver';

-- 3. Il guadagno non è più +1 -------------------------------------------------
ALTER TABLE gm_shop_upgrades DROP CONSTRAINT IF EXISTS gm_shop_upgrades_plus_one;
ALTER TABLE gm_shop_upgrades DROP CONSTRAINT IF EXISTS gm_shop_upgrades_value_range;
ALTER TABLE gm_shop_upgrades
  ADD CONSTRAINT gm_shop_upgrades_value_range
  CHECK (
    old_value IS NULL
    OR (old_value BETWEEN 0 AND 99 AND new_value BETWEEN old_value + 1 AND 99 AND new_value <= old_value + 3)
  ) NOT VALID;  -- vale per le righe nuove; le vecchie non bloccano la migration
-- Dopo aver controllato i dati: ALTER TABLE gm_shop_upgrades VALIDATE CONSTRAINT gm_shop_upgrades_value_range;

-- 4. Limite: 2 upgrade per giocatore a stagione -----------------------------
CREATE OR REPLACE FUNCTION check_upgrade_limit()
RETURNS trigger AS $$
DECLARE
  upgrade_count integer;
BEGIN
  SELECT COUNT(*) INTO upgrade_count
  FROM gm_shop_upgrades
  WHERE season_id = NEW.season_id
    AND user_id = NEW.user_id
    AND player_slug = NEW.player_slug;

  IF upgrade_count >= 2 THEN
    RAISE EXCEPTION 'Limite raggiunto: questo giocatore ha già 2 upgrade nella stagione corrente (2/2)';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 5. Cartellini: più cartellini, e più livelli dello stesso cartellino, nella stessa stagione --
-- Prima UNIQUE(season, user, player, attribute_key) permetteva un solo cartellino a stagione
-- (tutti usano la stessa attribute_key). Ora l'unicità include nome e livello di arrivo:
-- Bronze poi Silver dello stesso cartellino si può, ma ogni passo conta come 1 upgrade (limite 2).
ALTER TABLE gm_shop_upgrades ADD COLUMN IF NOT EXISTS badge_name text;
ALTER TABLE gm_shop_upgrades ADD COLUMN IF NOT EXISTS badge_tier text;

UPDATE gm_shop_upgrades u
SET badge_name = t.badge_name
FROM gm_shop_transactions t
WHERE t.id = u.transaction_id AND t.badge_name IS NOT NULL AND u.badge_name IS NULL;

UPDATE gm_shop_upgrades u
SET badge_tier = t.new_tier
FROM gm_shop_transactions t
WHERE t.id = u.transaction_id AND t.badge_name IS NOT NULL AND u.badge_tier IS NULL;

DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT con.conname
    FROM pg_constraint con
    WHERE con.conrelid = 'gm_shop_upgrades'::regclass
      AND con.contype = 'u'
      AND pg_get_constraintdef(con.oid) ILIKE '%attribute_key%'
  LOOP
    EXECUTE format('ALTER TABLE gm_shop_upgrades DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS gm_shop_upgrades_once_per_season
  ON gm_shop_upgrades (season_id, user_id, player_slug, attribute_key, COALESCE(badge_name, ''), COALESCE(badge_tier, ''));

-- 6. Transazioni: attributi dichiarati dal GM per i cartellini (controllo admin) ----
ALTER TABLE gm_shop_transactions
  ADD COLUMN IF NOT EXISTS declared_attributes jsonb;

COMMENT ON COLUMN gm_shop_transactions.declared_attributes IS
  'Valori attributo dichiarati a mano dal GM per un acquisto cartellino: [{key, value, min}]. Gli admin li verificano.';

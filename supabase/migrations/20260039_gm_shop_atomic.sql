-- GM Shop: acquisto e annullamento atomici.
--  * gm_shop_purchase: controlla saldo e limite, scrive transazione + upgrade + addebito in UNA transazione,
--    con un blocco per (utente, stagione): due richieste parallele non possono più sforare saldo o limite.
--  * gm_shop_cancel_transaction: annulla e rimborsa una sola volta (doppio click o retry non rimborsano due volte).
-- Le funzioni sono eseguibili solo dal service role (le chiama il server, mai il browser).

-- Un solo rimborso per transazione
CREATE UNIQUE INDEX IF NOT EXISTS gm_credit_ledger_one_refund_per_tx
  ON gm_credit_ledger (reference_id)
  WHERE type = 'adjustment' AND reference_id IS NOT NULL;

CREATE OR REPLACE FUNCTION gm_shop_purchase(
  p_user_id       uuid,
  p_season_id     uuid,
  p_franchise_id  uuid,
  p_player_slug   text,
  p_attribute_key text,
  p_old_value     integer,
  p_new_value     integer,
  p_gc_cost       integer,
  p_badge_name    text,
  p_old_tier      text,
  p_new_tier      text,
  p_declared      jsonb,
  p_note          text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance integer;
  v_count   integer;
  v_tx      uuid;
BEGIN
  IF p_gc_cost IS NULL OR p_gc_cost <= 0 THEN
    RAISE EXCEPTION 'Costo non valido';
  END IF;

  -- Serializza tutti gli acquisti dello stesso GM nella stessa stagione
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_season_id::text, 0));

  SELECT COALESCE(SUM(amount), 0) INTO v_balance
  FROM gm_credit_ledger
  WHERE user_id = p_user_id AND season_id = p_season_id;
  IF v_balance < p_gc_cost THEN
    RAISE EXCEPTION 'GC insufficienti: hai % GC, servono % GC', v_balance, p_gc_cost;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM gm_shop_upgrades
  WHERE season_id = p_season_id AND user_id = p_user_id AND player_slug = p_player_slug;
  IF v_count >= 2 THEN
    RAISE EXCEPTION 'Limite raggiunto: questo giocatore ha già 2 upgrade nella stagione corrente (2/2)';
  END IF;

  INSERT INTO gm_shop_transactions (
    season_id, user_id, franchise_id, player_slug, attribute_key,
    old_value, new_value, gc_cost, badge_name, old_tier, new_tier, declared_attributes
  ) VALUES (
    p_season_id, p_user_id, p_franchise_id, p_player_slug, p_attribute_key,
    p_old_value, p_new_value, p_gc_cost, p_badge_name, p_old_tier, p_new_tier, p_declared
  ) RETURNING id INTO v_tx;

  INSERT INTO gm_shop_upgrades (
    transaction_id, season_id, user_id, player_slug, attribute_key,
    old_value, new_value, gc_cost, badge_name, badge_tier
  ) VALUES (
    v_tx, p_season_id, p_user_id, p_player_slug, p_attribute_key,
    p_old_value, p_new_value, p_gc_cost, p_badge_name, p_new_tier
  );

  INSERT INTO gm_credit_ledger (season_id, user_id, amount, type, reference_id, note, created_by)
  VALUES (p_season_id, p_user_id, -p_gc_cost, 'spent', v_tx, p_note, p_user_id);

  RETURN v_tx;
END;
$$;

CREATE OR REPLACE FUNCTION gm_shop_cancel_transaction(
  p_tx_id    uuid,
  p_admin_id uuid,
  p_note     text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx gm_shop_transactions%ROWTYPE;
BEGIN
  -- "Prenota" la transazione: solo la prima chiamata la trova ancora non annullata
  UPDATE gm_shop_transactions
  SET cancelled_at = now(), cancelled_by = p_admin_id
  WHERE id = p_tx_id AND cancelled_at IS NULL
  RETURNING * INTO v_tx;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  DELETE FROM gm_shop_upgrades WHERE transaction_id = p_tx_id;

  INSERT INTO gm_credit_ledger (season_id, user_id, amount, type, reference_id, note, created_by)
  VALUES (v_tx.season_id, v_tx.user_id, v_tx.gc_cost, 'adjustment', p_tx_id, p_note, p_admin_id);

  RETURN v_tx.gc_cost;
END;
$$;

REVOKE ALL ON FUNCTION gm_shop_purchase(uuid, uuid, uuid, text, text, integer, integer, integer, text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION gm_shop_purchase(uuid, uuid, uuid, text, text, integer, integer, integer, text, text, text, jsonb, text) TO service_role;
REVOKE ALL ON FUNCTION gm_shop_cancel_transaction(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION gm_shop_cancel_transaction(uuid, uuid, text) TO service_role;

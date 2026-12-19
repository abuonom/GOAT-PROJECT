-- Sostituzione GM / disattivazione account senza perdere lo storico.
--
-- Prima: eliminare un account era bloccato da FK "NO ACTION" anche su colonne che dicono
-- solo "chi ha fatto l'operazione" (created_by, updated_by, actor_id ...).
-- Ora quelle colonne diventano opzionali e passano a NULL quando l'account viene eliminato:
-- lo storico (crediti, acquisti, audit) resta, si perde solo il nome di chi l'ha registrato.
-- Le colonne user_id (storico di un GM: franchigia, crediti, acquisti) restano bloccanti:
-- per quegli account l'app usa "Disattiva" invece di "Elimina".

ALTER TABLE audit_log ALTER COLUMN actor_id DROP NOT NULL;
ALTER TABLE gm_credit_ledger ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE roster_memberships ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE goat_draft_sessions ALTER COLUMN created_by DROP NOT NULL;

ALTER TABLE audit_log DROP CONSTRAINT audit_log_actor_id_fkey,
  ADD CONSTRAINT audit_log_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE audit_log DROP CONSTRAINT audit_log_subject_id_fkey,
  ADD CONSTRAINT audit_log_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE gm_credit_ledger DROP CONSTRAINT gm_credit_ledger_created_by_fkey,
  ADD CONSTRAINT gm_credit_ledger_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE roster_memberships DROP CONSTRAINT roster_memberships_created_by_fkey,
  ADD CONSTRAINT roster_memberships_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE gm_shop_transactions DROP CONSTRAINT gm_shop_transactions_cancelled_by_fkey,
  ADD CONSTRAINT gm_shop_transactions_cancelled_by_fkey FOREIGN KEY (cancelled_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE gm_shop_transactions DROP CONSTRAINT gm_shop_transactions_processed_by_fkey,
  ADD CONSTRAINT gm_shop_transactions_processed_by_fkey FOREIGN KEY (processed_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE goat_draft_sessions DROP CONSTRAINT goat_draft_sessions_created_by_fkey,
  ADD CONSTRAINT goat_draft_sessions_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE dunkest_draft_access DROP CONSTRAINT dunkest_draft_access_reviewed_by_fkey,
  ADD CONSTRAINT dunkest_draft_access_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE franchise_season_games DROP CONSTRAINT franchise_season_games_updated_by_fkey,
  ADD CONSTRAINT franchise_season_games_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE shop_state DROP CONSTRAINT shop_state_updated_by_fkey,
  ADD CONSTRAINT shop_state_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE feature_flags DROP CONSTRAINT feature_flags_updated_by_fkey,
  ADD CONSTRAINT feature_flags_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;

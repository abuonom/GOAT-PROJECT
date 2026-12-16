-- Playoff e Coppa: disponibilità oraria dei GM per serie/partita.
--  * playoff_rounds: i turni della stagione (play-in, playoff, coppa) con data di inizio e durata in giorni.
--  * playoff_series: gli scontri (serie al meglio di N, o partita secca con best_of = 1).
--    start_date, se valorizzata, anticipa l'inizio della finestra rispetto al turno
--    (chi si qualifica in coppa può giocare subito, senza aspettare la fine del turno precedente).
--  * series_availability: una riga per (serie, lato, giorno): 24 caratteri '0'/'1' (un'ora ciascuno)
--    e l'istante di conferma. Un giorno confermato NON si modifica più (nemmeno dall'admin): lo impone il database.
-- Tutte le tabelle hanno RLS attiva e nessuna policy: ci si accede solo dal server con il service role,
-- che applica le regole di visibilità (un GM non vede mai le ore dell'altro prima della conferma di entrambi).

CREATE TABLE IF NOT EXISTS playoff_rounds (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id     uuid NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('playoff', 'cup')),
  name          text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
  sort_order    integer NOT NULL DEFAULT 0,
  start_date    date NOT NULL,
  duration_days integer NOT NULL CHECK (duration_days BETWEEN 1 AND 14),
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS playoff_rounds_season_order_uidx ON playoff_rounds (season_id, sort_order);

CREATE TABLE IF NOT EXISTS playoff_series (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id       uuid NOT NULL REFERENCES playoff_rounds(id) ON DELETE CASCADE,
  franchise_a_id uuid NOT NULL REFERENCES franchises(id),
  franchise_b_id uuid NOT NULL REFERENCES franchises(id),
  best_of        integer NOT NULL DEFAULT 1 CHECK (best_of BETWEEN 1 AND 9),
  played         boolean NOT NULL DEFAULT false,
  start_date     date,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (franchise_a_id <> franchise_b_id)
);

CREATE INDEX IF NOT EXISTS playoff_series_round_idx ON playoff_series (round_id);
CREATE INDEX IF NOT EXISTS playoff_series_a_idx ON playoff_series (franchise_a_id);
CREATE INDEX IF NOT EXISTS playoff_series_b_idx ON playoff_series (franchise_b_id);

CREATE TABLE IF NOT EXISTS series_availability (
  series_id    uuid NOT NULL REFERENCES playoff_series(id) ON DELETE CASCADE,
  side         text NOT NULL CHECK (side IN ('A', 'B')),
  day          integer NOT NULL CHECK (day BETWEEN 0 AND 13),
  hours        text NOT NULL CHECK (hours ~ '^[01]{24}$'),
  confirmed_at timestamptz,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (series_id, side, day)
);

REVOKE ALL ON playoff_rounds, playoff_series, series_availability FROM anon, authenticated;

ALTER TABLE playoff_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE playoff_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE series_availability ENABLE ROW LEVEL SECURITY;

-- Rete di sicurezza: un giorno confermato non si cambia e la conferma non si toglie, qualunque sia il chiamante.
CREATE OR REPLACE FUNCTION series_availability_lock_confirmed()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.confirmed_at IS NOT NULL THEN
    RAISE EXCEPTION 'DAY_CONFIRMED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS series_availability_lock_confirmed ON series_availability;
CREATE TRIGGER series_availability_lock_confirmed
  BEFORE UPDATE ON series_availability
  FOR EACH ROW EXECUTE FUNCTION series_availability_lock_confirmed();

-- Anche la cancellazione (diretta o a cascata da serie/turno) non può cancellare un giorno confermato.
CREATE OR REPLACE FUNCTION series_availability_protect_confirmed_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.confirmed_at IS NOT NULL THEN
    RAISE EXCEPTION 'DAY_CONFIRMED' USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS series_availability_protect_confirmed_delete ON series_availability;
CREATE TRIGGER series_availability_protect_confirmed_delete
  BEFORE DELETE ON series_availability
  FOR EACH ROW EXECUTE FUNCTION series_availability_protect_confirmed_delete();

-- Salva (ed eventualmente conferma) uno o più giorni di un GM in un'unica transazione.
-- p_days: [{ "day": 0, "hours": "000...111", "confirm": true }, ...]
-- Se anche un solo giorno è già confermato, non scrive nulla e solleva DAY_CONFIRMED.
CREATE OR REPLACE FUNCTION playoff_save_days(p_series_id uuid, p_side text, p_days jsonb)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_item  jsonb;
  v_count integer;
BEGIN
  IF p_side NOT IN ('A', 'B') THEN
    RAISE EXCEPTION 'INVALID_SIDE';
  END IF;
  IF p_days IS NULL OR jsonb_typeof(p_days) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_DAYS';
  END IF;

  -- In ordine di giorno: due salvataggi paralleli dello stesso GM non possono bloccarsi a vicenda.
  FOR v_item IN SELECT e FROM jsonb_array_elements(p_days) AS e ORDER BY (e ->> 'day')::integer LOOP
    INSERT INTO public.series_availability AS sa (series_id, side, day, hours, confirmed_at, updated_at)
    VALUES (
      p_series_id,
      p_side,
      (v_item ->> 'day')::integer,
      v_item ->> 'hours',
      CASE WHEN (v_item ->> 'confirm')::boolean THEN now() ELSE NULL END,
      now()
    )
    ON CONFLICT (series_id, side, day) DO UPDATE
      SET hours = EXCLUDED.hours,
          confirmed_at = EXCLUDED.confirmed_at,
          updated_at = now()
      WHERE sa.confirmed_at IS NULL;

    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count = 0 THEN
      RAISE EXCEPTION 'DAY_CONFIRMED' USING ERRCODE = 'P0001';
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION playoff_save_days(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION playoff_save_days(uuid, text, jsonb) TO service_role;

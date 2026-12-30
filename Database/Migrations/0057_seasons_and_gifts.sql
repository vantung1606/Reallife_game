-- Seasons with badges, a present for every day somebody comes by, vehicles that wait to be fetched, and bundles for one transfer.
CREATE TABLE season_wallets (
  character_id uuid NOT NULL REFERENCES characters(id), season text NOT NULL CHECK (season ~ '^[a-z0-9]{3,20}$'), balance integer NOT NULL DEFAULT 0, PRIMARY KEY (character_id, season), CONSTRAINT ck_enough_badges CHECK (balance >= 0));
CREATE TABLE season_entries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, character_id uuid NOT NULL, season text NOT NULL, amount integer NOT NULL CHECK (amount <> 0),
  kind text NOT NULL CHECK (kind IN ('task','trade')), key text NOT NULL CHECK (length(key) BETWEEN 2 AND 100), created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (character_id, season, kind, key), CHECK ((amount > 0) = (kind = 'task')), FOREIGN KEY (character_id, season) REFERENCES season_wallets(character_id, season));
COMMENT ON COLUMN season_entries.key IS 'Makes every movement happen once: the day and task, or the trade and which time it is.';
CREATE FUNCTION apply_season_entry() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = realm, pg_temp AS $$
BEGIN UPDATE season_wallets SET balance = balance + NEW.amount WHERE character_id = NEW.character_id AND season = NEW.season; RETURN NULL; END $$;
CREATE TRIGGER t_apply AFTER INSERT ON season_entries FOR EACH ROW EXECUTE FUNCTION apply_season_entry();
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON season_entries FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- One present a day for an account, whatever character comes by.
CREATE TABLE login_gifts (
  user_id uuid NOT NULL REFERENCES users(id), day date NOT NULL, character_id uuid NOT NULL REFERENCES characters(id), step smallint NOT NULL CHECK (step BETWEEN 0 AND 6), taken_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, day));
CREATE INDEX ix_login_gifts_character ON login_gifts(character_id);

-- A vehicle that was won or paid for and waits in the bag until its owner has room for it.
CREATE TABLE vehicle_vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), character_id uuid NOT NULL REFERENCES characters(id), model_code text NOT NULL REFERENCES vehicle_models(code), source text NOT NULL CHECK (length(source) BETWEEN 3 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(), used_at timestamptz, UNIQUE (character_id, source));
CREATE INDEX ix_vouchers_model ON vehicle_vouchers(model_code);

-- An order can now hold a bundle: things for one character, with or without diamonds.
ALTER TABLE gem_orders ADD COLUMN character_id uuid REFERENCES characters(id), DROP CONSTRAINT gem_orders_gems_check, ADD CONSTRAINT gem_orders_gems_check CHECK (gems > 0 OR character_id IS NOT NULL AND gems = 0);
CREATE INDEX ix_gem_orders_character ON gem_orders(character_id) WHERE character_id IS NOT NULL;
ALTER TABLE gem_entries DROP CONSTRAINT gem_entries_kind_check, ADD CONSTRAINT gem_entries_kind_check CHECK (kind IN ('weekly','daily','top_up','exchange','outfit','speed','login','season'));
ALTER TABLE gem_entries DROP CONSTRAINT ck_gem_direction, ADD CONSTRAINT ck_gem_direction CHECK ((amount > 0) = (kind IN ('weekly','daily','top_up','login','season')));

GRANT SELECT ON season_wallets, season_entries, login_gifts, vehicle_vouchers TO realm_app;
GRANT INSERT (character_id, season) ON season_wallets TO realm_app;
GRANT INSERT ON season_entries, login_gifts, vehicle_vouchers TO realm_app;
GRANT UPDATE (used_at) ON vehicle_vouchers TO realm_app;

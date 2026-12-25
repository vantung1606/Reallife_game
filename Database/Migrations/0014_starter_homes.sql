-- A new life: one small plot, one simple house, basic furniture and a bank account for every new player.

-- Plots set aside for newcomers, and the houses residents already live in between them.
CREATE TABLE starter_plots (
  parcel_id uuid PRIMARY KEY REFERENCES land_parcels(id),
  setting text NOT NULL CHECK (setting IN ('central','working','lakeside','suburb','growth')),
  terrain text NOT NULL,
  is_resident boolean NOT NULL DEFAULT false);         -- lived in by a city resident; never given to a player
CREATE INDEX ix_starter_plots_setting ON starter_plots(setting) WHERE NOT is_resident;

-- One plot per account, ever: the primary key makes a second grant impossible.
CREATE TABLE starter_grants (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  character_id uuid NOT NULL UNIQUE REFERENCES characters(id),
  parcel_id uuid NOT NULL UNIQUE REFERENCES starter_plots(parcel_id),
  granted_at timestamptz NOT NULL DEFAULT now());
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON starter_grants FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER t_no_truncate BEFORE TRUNCATE ON starter_grants FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation();

-- Land may also change hands as a starter grant: free, from the city, and only with a matching grant.
ALTER TABLE property_transactions DROP CONSTRAINT property_transactions_type_check;
ALTER TABLE property_transactions ADD CONSTRAINT property_transactions_type_check CHECK (type IN ('sale','gift','inheritance','court_order','starter_grant'));
CREATE FUNCTION check_starter_grant() RETURNS trigger LANGUAGE plpgsql SET search_path = realm, public, pg_temp AS $$
BEGIN
  IF NEW.type <> 'starter_grant' THEN RETURN NULL; END IF;
  IF NEW.price <> 0 OR NOT EXISTS (
    SELECT 1 FROM starter_grants g JOIN starter_plots p ON p.parcel_id = g.parcel_id AND NOT p.is_resident
    JOIN parcel_ownership t ON t.id = NEW.to_ownership_id AND t.character_id = g.character_id
    JOIN parcel_ownership f ON f.id = NEW.from_ownership_id AND f.owner_type = 'government' WHERE g.parcel_id = NEW.parcel_id) THEN
    RAISE EXCEPTION 'transfer % does not match a starter grant', NEW.id USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER t_grant AFTER INSERT ON property_transactions
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_starter_grant();

-- The house standing on a plot. Colours are indexes into the client's palettes.
CREATE TABLE homes (
  parcel_id uuid PRIMARY KEY REFERENCES land_parcels(id),
  level smallint NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 5),
  wall_color smallint NOT NULL CHECK (wall_color BETWEEN 0 AND 7),
  roof_color smallint NOT NULL CHECK (roof_color BETWEEN 0 AND 3),
  lights_on boolean NOT NULL DEFAULT true,
  built_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE household_items (
  code text PRIMARY KEY, name text NOT NULL, description text NOT NULL,
  reference_price bigint NOT NULL CHECK (reference_price > 0));
-- Every piece of furniture is its own object with one owner. Without a parcel it is in storage.
CREATE TABLE character_furniture (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id uuid NOT NULL REFERENCES characters(id), item_code text NOT NULL REFERENCES household_items(code),
  parcel_id uuid REFERENCES homes(parcel_id),
  x numeric(5,2), z numeric(5,2), turn smallint CHECK (turn BETWEEN 0 AND 3),   -- metres from the middle of the house, +z to the street
  acquired_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(parcel_id, x, z, turn) IN (0, 4)));
CREATE INDEX ix_furniture_character ON character_furniture(character_id);
CREATE INDEX ix_furniture_parcel ON character_furniture(parcel_id) WHERE parcel_id IS NOT NULL;
CREATE INDEX ix_furniture_item ON character_furniture(item_code);

CREATE SEQUENCE bank_account_number_seq START 100001;
ALTER TABLE bank_accounts ADD COLUMN character_id uuid REFERENCES characters(id);
ALTER TABLE bank_accounts ALTER COLUMN account_number SET DEFAULT '9704' || lpad(nextval('bank_account_number_seq')::text, 8, '0');
CREATE UNIQUE INDEX ux_bank_checking ON bank_accounts(character_id) WHERE type = 'checking';

GRANT SELECT ON starter_plots, starter_grants, homes, household_items, character_furniture TO realm_app;
GRANT INSERT ON starter_grants, homes, character_furniture, bank_transactions TO realm_app;
GRANT INSERT (ledger_account_id, type, character_id) ON bank_accounts TO realm_app;
GRANT UPDATE (lights_on) ON homes TO realm_app;
GRANT USAGE ON SEQUENCE bank_account_number_seq TO realm_app;

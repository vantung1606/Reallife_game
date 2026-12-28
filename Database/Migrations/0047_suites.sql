-- Flats and hotel rooms. Which there are follows from the building (Realm.Domain/Suites.cs); here is only what people did with them. code: 501 is the first door on the fifth floor.
ALTER TABLE locations DROP CONSTRAINT locations_kind_check, ADD CONSTRAINT locations_kind_check CHECK (kind IN ('lot','home','apartment','mall','shop','restaurant','cafe','office','hospital','police','military','school','industrial','farm','parking','bus_station','park','fire_station','court','city_hall','land_registry','bank','post_office','utility','plot','yard','garage','pet_center','bar','hotel','casino'));

CREATE TABLE suites (
  parcel_id uuid NOT NULL REFERENCES land_parcels(id), code integer NOT NULL CHECK (code BETWEEN 200 AND 9999), style smallint NOT NULL DEFAULT 0 CHECK (style BETWEEN 0 AND 9), quality smallint NOT NULL DEFAULT 1 CHECK (quality BETWEEN 1 AND 3),
  locked boolean NOT NULL DEFAULT true, lights_on boolean NOT NULL DEFAULT true, PRIMARY KEY (parcel_id, code));

CREATE TABLE suite_ownership (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parcel_id uuid NOT NULL, code integer NOT NULL, character_id uuid NOT NULL REFERENCES characters(id), price bigint NOT NULL CHECK (price >= 0),
  certificate text NOT NULL UNIQUE DEFAULT 'CH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), bought_at timestamptz NOT NULL DEFAULT now(), released_at timestamptz,
  sale_price bigint CHECK (sale_price > 0), rent_price bigint CHECK (rent_price > 0), fees_paid_until timestamptz NOT NULL DEFAULT now(), ledger_transaction_id uuid UNIQUE REFERENCES ledger_transactions(id), FOREIGN KEY (parcel_id, code) REFERENCES suites(parcel_id, code));
-- Whatever the program does, a flat has one owner and one tenant at a time.
CREATE UNIQUE INDEX ux_suite_owner ON suite_ownership(parcel_id, code) WHERE released_at IS NULL;
CREATE INDEX ix_suite_ownership_character ON suite_ownership(character_id) WHERE released_at IS NULL;

CREATE TABLE suite_leases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parcel_id uuid NOT NULL, code integer NOT NULL, character_id uuid NOT NULL REFERENCES characters(id), landlord_character_id uuid REFERENCES characters(id), is_hotel boolean NOT NULL,
  day_price bigint NOT NULL CHECK (day_price > 0), paid bigint NOT NULL CHECK (paid > 0), deposit bigint NOT NULL DEFAULT 0 CHECK (deposit >= 0), starts_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz NOT NULL, ended_at timestamptz, reason text NOT NULL DEFAULT '',
  ledger_transaction_id uuid UNIQUE REFERENCES ledger_transactions(id), CHECK (ends_at > starts_at), FOREIGN KEY (parcel_id, code) REFERENCES suites(parcel_id, code));
CREATE UNIQUE INDEX ux_suite_lease ON suite_leases(parcel_id, code) WHERE ended_at IS NULL;
CREATE INDEX ix_suite_leases_character ON suite_leases(character_id, starts_at DESC);
CREATE INDEX ix_suite_leases_landlord ON suite_leases(landlord_character_id) WHERE landlord_character_id IS NOT NULL;
CREATE INDEX ix_suite_leases_ends ON suite_leases(ends_at) WHERE ended_at IS NULL;

CREATE TABLE suite_keys (parcel_id uuid NOT NULL, code integer NOT NULL, character_id uuid NOT NULL REFERENCES characters(id), given_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (parcel_id, code, character_id), FOREIGN KEY (parcel_id, code) REFERENCES suites(parcel_id, code));
CREATE INDEX ix_suite_keys_character ON suite_keys(character_id);

GRANT SELECT, INSERT ON suites, suite_ownership, suite_leases, suite_keys TO realm_app;
GRANT UPDATE (style, quality, locked, lights_on) ON suites TO realm_app;
GRANT UPDATE (released_at, sale_price, rent_price, fees_paid_until) ON suite_ownership TO realm_app;
GRANT UPDATE (paid, ends_at, ended_at, reason) ON suite_leases TO realm_app;
GRANT DELETE ON suite_keys TO realm_app;

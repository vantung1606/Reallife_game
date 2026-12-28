-- Fights, arrests and fines that can stay unpaid; damage, repairs and compensation for cars; pets.
ALTER TABLE ledger_transactions DROP CONSTRAINT ledger_transactions_kind_check, ADD CONSTRAINT ledger_transactions_kind_check CHECK (kind IN ('starting_grant','transfer','property_sale','salary','tax','fine','fine_refund','loan','loan_payment','interest','deposit','withdrawal','rent','purchase','reward','vehicle_sale','resale','construction','business','compensation'));

-- custody: the person is held at the station until this one is settled. reason: what the officer reads out.
ALTER TABLE fines ADD COLUMN custody boolean NOT NULL DEFAULT false, ADD COLUMN reason text NOT NULL DEFAULT '', ADD COLUMN settled_at timestamptz, ADD COLUMN served boolean NOT NULL DEFAULT false;
CREATE INDEX ix_fines_open ON fines(character_id) WHERE status = 'unpaid';
GRANT UPDATE (status, ledger_transaction_id, custody, settled_at, served) ON fines TO realm_app;
GRANT INSERT ON evidence_records TO realm_app;

-- Front, back, sides, engine, lamps and glass in percent; what they mean is in Realm.Domain/Crash.cs.
ALTER TABLE vehicles ADD COLUMN damage smallint[] NOT NULL DEFAULT '{0,0,0,0,0,0}' CHECK (cardinality(damage) = 6 AND 0 <= ALL (damage) AND 100 >= ALL (damage)), ADD COLUMN repair_until timestamptz;
GRANT UPDATE (damage, repair_until) ON vehicles TO realm_app;

-- One row for every accident. The id is made by the simulation, so the same accident cannot be written, or paid, twice.
CREATE TABLE vehicle_crashes (
  id uuid PRIMARY KEY, vehicle_id uuid NOT NULL REFERENCES vehicles(id), character_id uuid NOT NULL REFERENCES characters(id),
  against text NOT NULL CHECK (against IN ('traffic','player','wall','post')), other_character_id uuid REFERENCES characters(id),
  speed numeric(5,1) NOT NULL CHECK (speed >= 0), hurt smallint[] NOT NULL CHECK (cardinality(hurt) = 6), blame numeric(3,2) NOT NULL CHECK (blame BETWEEN 0 AND 1),
  own_cost bigint NOT NULL CHECK (own_cost >= 0), other_cost bigint NOT NULL CHECK (other_cost >= 0),
  settled bigint NOT NULL DEFAULT 0,                                    -- cents paid to the driver, or negative: paid by the driver
  ledger_transaction_id uuid UNIQUE REFERENCES ledger_transactions(id), fine_id uuid REFERENCES fines(id), happened_at timestamptz NOT NULL DEFAULT now(),
  CHECK (against = 'player' OR other_character_id IS NULL));
CREATE INDEX ix_crashes_character ON vehicle_crashes(character_id, happened_at DESC);
CREATE INDEX ix_crashes_vehicle ON vehicle_crashes(vehicle_id);
CREATE INDEX ix_crashes_other ON vehicle_crashes(other_character_id) WHERE other_character_id IS NOT NULL;
CREATE INDEX ix_crashes_fine ON vehicle_crashes(fine_id) WHERE fine_id IS NOT NULL;

-- The breeds, their prices and what they need are in Realm.Domain/Pets.cs. The needs are as of cared_at and go on from there.
CREATE TABLE pets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), character_id uuid NOT NULL REFERENCES characters(id), breed text NOT NULL CHECK (breed ~ '^[a-z]{2,20}$'),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 20), food numeric(5,2) NOT NULL, water numeric(5,2) NOT NULL, clean numeric(5,2) NOT NULL, rest numeric(5,2) NOT NULL, mood numeric(5,2) NOT NULL, bond numeric(5,2) NOT NULL,
  CHECK (food BETWEEN 0 AND 100 AND water BETWEEN 0 AND 100 AND clean BETWEEN 0 AND 100 AND rest BETWEEN 0 AND 100 AND mood BETWEEN 0 AND 100 AND bond BETWEEN 0 AND 100),
  seen_at timestamptz NOT NULL DEFAULT now(), cared_at timestamptz[] NOT NULL DEFAULT array_fill('epoch'::timestamptz, ARRAY[6]) CHECK (cardinality(cared_at) = 6),
  companion boolean NOT NULL DEFAULT false, walked_m integer NOT NULL DEFAULT 0 CHECK (walked_m >= 0), price bigint NOT NULL CHECK (price > 0), ledger_transaction_id uuid NOT NULL UNIQUE REFERENCES ledger_transactions(id), adopted_at timestamptz NOT NULL DEFAULT now());
COMMENT ON COLUMN pets.seen_at IS 'When the needs had the values of this row.';
CREATE INDEX ix_pets_character ON pets(character_id, adopted_at);
CREATE UNIQUE INDEX ux_pets_companion ON pets(character_id) WHERE companion;

ALTER TABLE locations DROP CONSTRAINT locations_kind_check, ADD CONSTRAINT locations_kind_check CHECK (kind IN ('lot','home','apartment','mall','shop','restaurant','cafe','office','hospital','police','military','school','industrial','farm','parking','bus_station','park','fire_station','court','city_hall','land_registry','bank','post_office','utility','plot','yard','garage','pet_center'));

GRANT SELECT ON vehicle_crashes, pets TO realm_app;
GRANT INSERT ON vehicle_crashes, pets TO realm_app;
GRANT UPDATE (name, food, water, clean, rest, mood, bond, seen_at, cared_at, companion, walked_m) ON pets TO realm_app;

-- Building one's own home: levels that take time to build, inner walls, colours, and furniture on every floor.
CREATE TABLE home_levels (
  level smallint PRIMARY KEY CHECK (level BETWEEN 1 AND 5),
  name text NOT NULL, description text NOT NULL,
  price bigint NOT NULL CHECK (price >= 0), minutes int NOT NULL CHECK (minutes >= 0));

-- Palette numbers like wall_color. Zero is how the house was when it was handed over.
ALTER TABLE homes
  ADD COLUMN door_color smallint NOT NULL DEFAULT 0 CHECK (door_color BETWEEN 0 AND 5),
  ADD COLUMN fence_style smallint NOT NULL DEFAULT 0 CHECK (fence_style BETWEEN 0 AND 3),
  ADD COLUMN floor_style smallint NOT NULL DEFAULT 0 CHECK (floor_style BETWEEN 0 AND 3),
  ADD COLUMN room_color smallint NOT NULL DEFAULT 0 CHECK (room_color BETWEEN 0 AND 5);

-- Inner walls the owner changed. A floor without a row has the standard rooms of its level.
CREATE TABLE home_layouts (
  parcel_id uuid NOT NULL REFERENCES homes(parcel_id), floor smallint NOT NULL CHECK (floor BETWEEN 0 AND 2),
  walls jsonb NOT NULL CHECK (jsonb_typeof(walls) = 'array'), doors jsonb NOT NULL CHECK (jsonb_typeof(doors) = 'array'),
  updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (parcel_id, floor));

ALTER TABLE character_furniture
  ADD COLUMN floor smallint NOT NULL DEFAULT 0 CHECK (floor BETWEEN 0 AND 2),
  ADD COLUMN color smallint NOT NULL DEFAULT 0 CHECK (color BETWEEN 0 AND 3);

-- Work on a house. It is paid when it starts; the house has its new level only when it is finished.
CREATE TABLE home_works (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_id uuid NOT NULL REFERENCES homes(parcel_id), character_id uuid NOT NULL REFERENCES characters(id),
  target_level smallint NOT NULL REFERENCES home_levels(level), price bigint NOT NULL CHECK (price >= 0),
  started_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz NOT NULL, finished_at timestamptz,
  CHECK (ends_at >= started_at));
CREATE UNIQUE INDEX ux_home_works_open ON home_works(parcel_id) WHERE finished_at IS NULL;
CREATE UNIQUE INDEX ux_home_works_level ON home_works(parcel_id, target_level);
CREATE INDEX ix_home_works_character ON home_works(character_id);
CREATE INDEX ix_home_works_level ON home_works(target_level);

ALTER TABLE household_items ADD COLUMN category text NOT NULL DEFAULT 'living' CHECK (category IN ('living','bedroom','kitchen','bathroom','study','decor')), ADD COLUMN sort_order smallint NOT NULL DEFAULT 0;

ALTER TABLE ledger_transactions DROP CONSTRAINT ledger_transactions_kind_check;
ALTER TABLE ledger_transactions ADD CONSTRAINT ledger_transactions_kind_check CHECK (kind IN
  ('starting_grant','transfer','property_sale','salary','tax','fine','fine_refund','loan','loan_payment','interest','deposit','withdrawal','rent','purchase','reward','vehicle_sale','resale'));

GRANT SELECT ON home_levels, home_layouts, home_works TO realm_app;
GRANT UPDATE (level, wall_color, roof_color, door_color, fence_style, floor_style, room_color) ON homes TO realm_app;
GRANT INSERT, UPDATE, DELETE ON home_layouts TO realm_app;
GRANT INSERT (parcel_id, character_id, target_level, price, ends_at), UPDATE (finished_at) ON home_works TO realm_app;
GRANT UPDATE (parcel_id, x, z, turn, floor, color), DELETE ON character_furniture TO realm_app;

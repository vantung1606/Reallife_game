-- A small garden behind every home: what can be grown, what grows there now, what was picked and what was sold.
CREATE TABLE crops (
  code text PRIMARY KEY REFERENCES goods(code),                  -- what is picked is a good: carried, eaten, cooked or sold
  seed_price bigint NOT NULL CHECK (seed_price > 0),             -- cents for the seed of one bed
  minutes smallint NOT NULL CHECK (minutes > 0),                 -- time in moist soil until it is ripe
  moist smallint NOT NULL CHECK (moist > 0),                     -- minutes the soil stays moist after watering
  least smallint NOT NULL CHECK (least > 0), most smallint NOT NULL, CHECK (most >= least AND most <= 20),
  xp smallint NOT NULL CHECK (xp > 0), min_level smallint NOT NULL DEFAULT 1 CHECK (min_level BETWEEN 1 AND 50), sort_order smallint NOT NULL UNIQUE);

-- A bed is written down only when something happens to it: grown is what had been reached at since, and from there it goes on until wet_until.
CREATE TABLE garden_beds (
  parcel_id uuid NOT NULL REFERENCES homes(parcel_id), bed smallint NOT NULL CHECK (bed BETWEEN 0 AND 5),
  crop_code text REFERENCES crops(code), sown_by uuid NOT NULL REFERENCES characters(id), sown_at timestamptz NOT NULL DEFAULT now(),
  grown double precision NOT NULL DEFAULT 0 CHECK (grown >= 0), since timestamptz NOT NULL DEFAULT now(), wet_until timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (parcel_id, bed));
COMMENT ON COLUMN garden_beds.grown IS 'Seconds in moist soil up to the moment in since.';
CREATE INDEX ix_garden_beds_crop ON garden_beds(crop_code) WHERE crop_code IS NOT NULL;
CREATE INDEX ix_garden_beds_sown_by ON garden_beds(sown_by);

CREATE TABLE garden_harvests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), character_id uuid NOT NULL REFERENCES characters(id), parcel_id uuid NOT NULL REFERENCES land_parcels(id), bed smallint NOT NULL,
  crop_code text NOT NULL REFERENCES crops(code), quantity smallint NOT NULL CHECK (quantity > 0), sown_at timestamptz NOT NULL, picked_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_garden_harvests_character ON garden_harvests(character_id, crop_code);
CREATE INDEX ix_garden_harvests_parcel ON garden_harvests(parcel_id);
CREATE INDEX ix_garden_harvests_crop ON garden_harvests(crop_code);

CREATE TABLE produce_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), character_id uuid NOT NULL REFERENCES characters(id), good_code text NOT NULL REFERENCES crops(code), quantity smallint NOT NULL CHECK (quantity > 0),
  total bigint NOT NULL CHECK (total > 0), ledger_transaction_id uuid NOT NULL UNIQUE REFERENCES ledger_transactions(id), sold_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_produce_sales_character ON produce_sales(character_id, sold_at);
CREATE INDEX ix_produce_sales_good ON produce_sales(good_code);

INSERT INTO stat_definitions VALUES ('gardening_xp','skill','Kinh nghiệm làm vườn','stored','xp',0,10000000,0,'Thu hoạch cây trong vườn','Không giảm','Cấp làm vườn và hạt giống gieo được');
INSERT INTO character_stats(character_id, stat_key, value) SELECT c.id, 'gardening_xp', 0 FROM characters c ON CONFLICT DO NOTHING;

GRANT SELECT ON crops, garden_beds, garden_harvests, produce_sales TO realm_app;
GRANT INSERT, UPDATE (crop_code, sown_by, sown_at, grown, since, wet_until) ON garden_beds TO realm_app;
GRANT INSERT ON garden_harvests, produce_sales TO realm_app;

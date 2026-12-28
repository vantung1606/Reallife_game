-- Farms: every character may have one farmstead of their own, buy more land for it, and grow, build and sell there.
-- Where the plots lie is a matter of the code (FarmGround); here is only what belongs to whom, what grows, and what it costs.
CREATE TABLE farm_crops (
  code text PRIMARY KEY, name text NOT NULL, about text NOT NULL, family text NOT NULL CHECK (family IN ('rau','qua','congnghiep','quy')), rarity smallint NOT NULL CHECK (rarity BETWEEN 1 AND 5),
  min_level smallint NOT NULL CHECK (min_level BETWEEN 1 AND 30), seed_price bigint NOT NULL CHECK (seed_price > 0), price bigint NOT NULL CHECK (price > 0),
  minutes int NOT NULL CHECK (minutes > 0), moist int NOT NULL CHECK (moist > 0),                   -- growing time, and how long the soil stays moist
  least smallint NOT NULL CHECK (least > 0), most smallint NOT NULL, CHECK (most >= least AND most <= 40), xp smallint NOT NULL CHECK (xp > 0),
  harvests smallint NOT NULL DEFAULT 1 CHECK (harvests BETWEEN 1 AND 20), again int NOT NULL DEFAULT 0, -- how often it is picked, and the minutes until it can be picked once more
  bugs smallint NOT NULL DEFAULT 0 CHECK (bugs BETWEEN 0 AND 100), sort_order smallint NOT NULL UNIQUE,
  CHECK ((harvests = 1) = (again = 0)), CHECK (again * 100 <= minutes * 46));                         -- a plant that was picked keeps its leaves
CREATE TABLE farm_land_prices (kind text PRIMARY KEY, name text NOT NULL, price bigint NOT NULL CHECK (price >= 0), min_level smallint NOT NULL CHECK (min_level BETWEEN 1 AND 30), sort_order smallint NOT NULL UNIQUE);
CREATE TABLE farm_work_prices (kind text NOT NULL, level smallint NOT NULL CHECK (level BETWEEN 1 AND 5), price bigint NOT NULL CHECK (price > 0), minutes smallint NOT NULL CHECK (minutes >= 0), min_level smallint NOT NULL CHECK (min_level BETWEEN 1 AND 30), PRIMARY KEY (kind, level));

CREATE TABLE farms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), character_id uuid NOT NULL UNIQUE REFERENCES characters(id), estate int NOT NULL UNIQUE CHECK (estate >= 0),
  name text NOT NULL CHECK (length(name) BETWEEN 3 AND 28), xp int NOT NULL DEFAULT 0 CHECK (xp >= 0), created_at timestamptz NOT NULL DEFAULT now());
COMMENT ON COLUMN farms.estate IS 'The number of the farmstead; nobody shares one.';
-- One row for every plot that has an owner. The primary key is what keeps two players from buying the same land.
CREATE TABLE farm_plots (plot int PRIMARY KEY CHECK (plot >= 0), farm_id uuid NOT NULL REFERENCES farms(id), paid bigint NOT NULL CHECK (paid >= 0), starter boolean NOT NULL DEFAULT false, bought_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_farm_plots_farm ON farm_plots(farm_id);
CREATE UNIQUE INDEX ux_farm_plots_starter ON farm_plots(farm_id) WHERE starter;

-- A square is written down only when something happens to it. A plant is as it was at since; what follows is worked out from the time.
CREATE TABLE farm_cells (
  plot int NOT NULL REFERENCES farm_plots(plot) ON DELETE CASCADE, cell smallint NOT NULL CHECK (cell >= 0), soil smallint NOT NULL DEFAULT 0 CHECK (soil BETWEEN 0 AND 3), crop_code text REFERENCES farm_crops(code),
  grown double precision NOT NULL DEFAULT 0 CHECK (grown >= 0), health double precision NOT NULL DEFAULT 80 CHECK (health BETWEEN 0 AND 100), since timestamptz NOT NULL DEFAULT now(), wet_until timestamptz NOT NULL DEFAULT now(), fed_until timestamptz NOT NULL DEFAULT now(),
  care smallint NOT NULL DEFAULT 0, harvest smallint NOT NULL DEFAULT 0 CHECK (harvest >= 0), seed int NOT NULL DEFAULT 0, pace double precision NOT NULL DEFAULT 1 CHECK (pace > 0), sown_at timestamptz,
  PRIMARY KEY (plot, cell), CHECK (crop_code IS NULL OR (soil = 2 AND sown_at IS NOT NULL)));
CREATE INDEX ix_farm_cells_crop ON farm_cells(crop_code) WHERE crop_code IS NOT NULL;

-- plot and cell are empty for what belongs to the farmstead as a whole: its fence and its gate.
CREATE TABLE farm_works (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), farm_id uuid NOT NULL REFERENCES farms(id), kind text NOT NULL, level smallint NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 5),
  plot int REFERENCES farm_plots(plot), cell smallint CHECK (cell >= 0), CHECK ((plot IS NULL) = (cell IS NULL)), ready_at timestamptz NOT NULL, spent bigint NOT NULL DEFAULT 0 CHECK (spent >= 0), built_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_farm_works_farm ON farm_works(farm_id);
CREATE UNIQUE INDEX ux_farm_works_place ON farm_works(plot, cell) WHERE plot IS NOT NULL;

CREATE TABLE farm_items (farm_id uuid NOT NULL REFERENCES farms(id), code text NOT NULL, quantity int NOT NULL CHECK (quantity >= 0), PRIMARY KEY (farm_id, code));
COMMENT ON TABLE farm_items IS 'Seeds (seed:<crop>), fertilizer and the like, and ornaments that wait to be set up.';
CREATE TABLE farm_store (farm_id uuid NOT NULL REFERENCES farms(id), crop_code text NOT NULL REFERENCES farm_crops(code), quality smallint NOT NULL CHECK (quality BETWEEN 1 AND 3), quantity int NOT NULL CHECK (quantity >= 0), PRIMARY KEY (farm_id, crop_code, quality));
CREATE TABLE farm_counters (farm_id uuid NOT NULL REFERENCES farms(id), key text NOT NULL, value bigint NOT NULL CHECK (value >= 0), PRIMARY KEY (farm_id, key));
CREATE TABLE farm_quest_claims (farm_id uuid NOT NULL REFERENCES farms(id), quest text NOT NULL, claimed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (farm_id, quest));
-- Everything that was bought, sold, picked, built or given. Rows are never changed.
CREATE TABLE farm_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, farm_id uuid NOT NULL REFERENCES farms(id), kind text NOT NULL CHECK (kind IN ('land_grant','land_buy','land_sell','seed_buy','harvest','sale','build','scrap','quest','level')),
  what text NOT NULL, plot int, quantity int NOT NULL DEFAULT 0, amount bigint NOT NULL DEFAULT 0, ledger_transaction_id uuid REFERENCES ledger_transactions(id), at timestamptz NOT NULL DEFAULT now());
COMMENT ON COLUMN farm_log.amount IS 'Cents: positive for money that came in, negative for money that was spent.';
CREATE INDEX ix_farm_log_farm ON farm_log(farm_id, id DESC);
CREATE INDEX ix_farm_log_sales ON farm_log(farm_id, at) WHERE kind = 'sale';

GRANT SELECT ON farm_crops, farm_land_prices, farm_work_prices, farms, farm_plots, farm_cells, farm_works, farm_items, farm_store, farm_counters, farm_quest_claims, farm_log TO realm_app;
GRANT UPDATE (price, seed_price, min_level, minutes) ON farm_crops TO realm_app;
GRANT UPDATE (price, min_level) ON farm_land_prices TO realm_app;
GRANT UPDATE (price, minutes, min_level) ON farm_work_prices TO realm_app;
GRANT INSERT, UPDATE (name, xp) ON farms TO realm_app;
GRANT INSERT, DELETE ON farm_plots TO realm_app;
GRANT INSERT, UPDATE, DELETE ON farm_cells TO realm_app;
GRANT INSERT, UPDATE (level, ready_at, spent), DELETE ON farm_works TO realm_app;
GRANT INSERT, UPDATE (quantity) ON farm_items, farm_store TO realm_app;
GRANT INSERT, UPDATE (value) ON farm_counters TO realm_app;
GRANT INSERT ON farm_quest_claims, farm_log TO realm_app;

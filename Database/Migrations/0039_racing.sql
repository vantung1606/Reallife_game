-- Racing World: cars for the track, what is built into them, and every race driven to its end. What cars can do and cost is in Realm.Domain/Racing/RaceCar.cs.
CREATE TABLE racing_cars (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), character_id uuid NOT NULL REFERENCES characters(id), model text NOT NULL CHECK (model ~ '^[a-z0-9]{2,20}$'), bought_at timestamptz NOT NULL DEFAULT now(), price bigint NOT NULL CHECK (price > 0), ledger_transaction_id uuid NOT NULL UNIQUE REFERENCES ledger_transactions(id),
  color smallint NOT NULL DEFAULT 0 CHECK (color BETWEEN 0 AND 11), rim smallint NOT NULL DEFAULT 0 CHECK (rim BETWEEN 0 AND 3), wing smallint NOT NULL DEFAULT 0 CHECK (wing BETWEEN 0 AND 3),
  engine smallint NOT NULL DEFAULT 0 CHECK (engine BETWEEN 0 AND 3), brakes smallint NOT NULL DEFAULT 0 CHECK (brakes BETWEEN 0 AND 3), tyres smallint NOT NULL DEFAULT 0 CHECK (tyres BETWEEN 0 AND 3), suspension smallint NOT NULL DEFAULT 0 CHECK (suspension BETWEEN 0 AND 3), gearbox smallint NOT NULL DEFAULT 0 CHECK (gearbox BETWEEN 0 AND 3), nitro smallint NOT NULL DEFAULT 0 CHECK (nitro BETWEEN 0 AND 3),
  damage smallint[] NOT NULL DEFAULT '{0,0,0,0}' CHECK (cardinality(damage) = 4 AND 0 <= ALL (damage) AND 100 >= ALL (damage)),   -- front, back, left, right in percent
  UNIQUE (character_id, model));
CREATE TABLE racing_rentals (
  character_id uuid NOT NULL REFERENCES characters(id), model text NOT NULL CHECK (model ~ '^[a-z0-9]{2,20}$'), until timestamptz NOT NULL, PRIMARY KEY (character_id, model));
CREATE TABLE races (
  id uuid PRIMARY KEY, track text NOT NULL CHECK (track ~ '^[a-z0-9]{2,20}$'), mode text NOT NULL CHECK (mode IN ('race','drift','time')), cup boolean NOT NULL DEFAULT false, level smallint NOT NULL CHECK (level BETWEEN 0 AND 3), laps smallint NOT NULL CHECK (laps BETWEEN 1 AND 20), started_at timestamptz NOT NULL, ended_at timestamptz NOT NULL DEFAULT now(), wet boolean NOT NULL DEFAULT false);
CREATE TABLE race_results (
  race_id uuid NOT NULL REFERENCES races(id) ON DELETE CASCADE, slot smallint NOT NULL CHECK (slot BETWEEN 0 AND 15), character_id uuid REFERENCES characters(id), name text NOT NULL, model text NOT NULL, place smallint NOT NULL CHECK (place BETWEEN 1 AND 16),
  time_ms integer CHECK (time_ms > 0), best_lap_ms integer CHECK (best_lap_ms > 0), score integer NOT NULL DEFAULT 0 CHECK (score >= 0), top_speed smallint NOT NULL CHECK (top_speed >= 0), reward bigint NOT NULL DEFAULT 0 CHECK (reward >= 0), xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
  PRIMARY KEY (race_id, slot));
CREATE INDEX ix_race_results_character ON race_results(character_id, race_id) WHERE character_id IS NOT NULL;
CREATE INDEX ix_races_track ON races(track, ended_at DESC);

INSERT INTO stat_definitions VALUES ('racing_xp','skill','Kinh nghiệm đua xe','stored','xp',0,10000000,0,'Đua về đích, vượt đối thủ','Không giảm','Cấp tay đua và những chiếc xe được phép mua');
INSERT INTO character_stats(character_id, stat_key, value) SELECT c.id, 'racing_xp', 0 FROM characters c ON CONFLICT DO NOTHING;

GRANT SELECT ON racing_cars, racing_rentals, races, race_results TO realm_app;
GRANT INSERT, UPDATE (color, rim, wing, engine, brakes, tyres, suspension, gearbox, nitro, damage) ON racing_cars TO realm_app;
GRANT INSERT, UPDATE (until) ON racing_rentals TO realm_app;
GRANT INSERT ON races, race_results TO realm_app;

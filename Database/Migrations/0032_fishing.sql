-- Fishing: what lives in the water, what one fishes with, what was caught, and the book every character fills.
CREATE TABLE fish_species (
  code text PRIMARY KEY CHECK (code ~ '^[a-z0-9_]{2,40}$'), name text NOT NULL UNIQUE, about text NOT NULL,
  waters text[] NOT NULL CHECK (cardinality(waters) > 0 AND waters <@ ARRAY['pond','lake','river','stream','sea']),
  rarity smallint NOT NULL CHECK (rarity BETWEEN 1 AND 5),
  min_cm smallint NOT NULL CHECK (min_cm > 0), max_cm smallint NOT NULL, CHECK (max_cm > min_cm),
  build numeric(5,1) NOT NULL CHECK (build > 0),                 -- kilograms of one that is a metre long
  force numeric(4,2) NOT NULL CHECK (force > 0),                 -- how hard a large one pulls; a bamboo rod holds 1
  price bigint NOT NULL CHECK (price > 0),                       -- cents for one of middle size
  from_hour smallint NOT NULL CHECK (from_hour BETWEEN 0 AND 23), to_hour smallint NOT NULL CHECK (to_hour BETWEEN 1 AND 24),
  seasons text[] NOT NULL CHECK (cardinality(seasons) > 0 AND seasons <@ ARRAY['spring','summer','autumn','winter']),
  baits text[] NOT NULL CHECK (cardinality(baits) > 0),
  xp smallint NOT NULL CHECK (xp > 0), sort_order smallint NOT NULL UNIQUE);
COMMENT ON COLUMN fish_species.from_hour IS 'City hours at which it feeds; from later than to means over midnight.';

CREATE TABLE fishing_gear (
  code text PRIMARY KEY CHECK (code ~ '^[a-z0-9_]{2,40}$'), name text NOT NULL UNIQUE, about text NOT NULL, kind text NOT NULL CHECK (kind IN ('rod','bait')),
  price bigint NOT NULL CHECK (price >= 0), pack smallint NOT NULL DEFAULT 1 CHECK (pack BETWEEN 1 AND 50), min_level smallint NOT NULL DEFAULT 1 CHECK (min_level BETWEEN 1 AND 50),
  strength numeric(4,2) NOT NULL DEFAULT 1 CHECK (strength > 0), reel numeric(4,2) NOT NULL DEFAULT 1 CHECK (reel > 0), reach numeric(4,1) NOT NULL DEFAULT 1 CHECK (reach > 0), luck numeric(4,2) NOT NULL DEFAULT 1 CHECK (luck > 0),
  sort_order smallint NOT NULL UNIQUE);
CREATE TABLE character_fishing_gear (
  character_id uuid NOT NULL REFERENCES characters(id), gear_code text NOT NULL REFERENCES fishing_gear(code),
  quantity smallint NOT NULL CHECK (quantity BETWEEN 0 AND 200), PRIMARY KEY (character_id, gear_code));
CREATE INDEX ix_character_fishing_gear_code ON character_fishing_gear(gear_code);

CREATE TABLE fish_catches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), character_id uuid NOT NULL REFERENCES characters(id), species_code text NOT NULL REFERENCES fish_species(code),
  water text NOT NULL CHECK (water IN ('pond','lake','river','stream','sea')), length_mm integer NOT NULL CHECK (length_mm > 0), weight_g integer NOT NULL CHECK (weight_g > 0), price bigint NOT NULL CHECK (price > 0),
  caught_at timestamptz NOT NULL DEFAULT now(), left_at timestamptz, left_as text CHECK (left_as IN ('sold','released')), ledger_transaction_id uuid REFERENCES ledger_transactions(id),
  CHECK ((left_at IS NULL) = (left_as IS NULL)), CHECK ((ledger_transaction_id IS NOT NULL) = (left_as IS NOT DISTINCT FROM 'sold')));
CREATE INDEX ix_catches_basket ON fish_catches(character_id, caught_at) WHERE left_at IS NULL;
CREATE INDEX ix_catches_species ON fish_catches(species_code);
CREATE INDEX ix_catches_sold ON fish_catches(character_id, left_at) WHERE left_as = 'sold';
CREATE INDEX ix_catches_ledger ON fish_catches(ledger_transaction_id) WHERE ledger_transaction_id IS NOT NULL;

-- One page for every kind a character has caught; the lists of the best are read from here.
CREATE TABLE fish_book (
  character_id uuid NOT NULL REFERENCES characters(id), species_code text NOT NULL REFERENCES fish_species(code), caught integer NOT NULL CHECK (caught > 0),
  best_mm integer NOT NULL CHECK (best_mm > 0), best_g integer NOT NULL CHECK (best_g > 0), first_at timestamptz NOT NULL DEFAULT now(), last_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (character_id, species_code));
CREATE INDEX ix_fish_book_best ON fish_book(best_g DESC);
CREATE INDEX ix_fish_book_species ON fish_book(species_code);

INSERT INTO stat_definitions VALUES ('fishing_xp','skill','Kinh nghiệm câu cá','stored','xp',0,10000000,0,'Câu được cá','Không giảm','Cấp câu cá và loại cần dùng được');
INSERT INTO character_stats(character_id, stat_key, value) SELECT c.id, 'fishing_xp', 0 FROM characters c ON CONFLICT DO NOTHING;

GRANT SELECT ON fish_species, fishing_gear, character_fishing_gear, fish_catches, fish_book TO realm_app;
GRANT INSERT, UPDATE (quantity) ON character_fishing_gear TO realm_app;
GRANT INSERT, UPDATE (left_at, left_as, ledger_transaction_id) ON fish_catches TO realm_app;
GRANT INSERT, UPDATE (caught, best_mm, best_g, last_at) ON fish_book TO realm_app;

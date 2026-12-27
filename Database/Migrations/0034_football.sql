-- The football ground: what its shop sells and lends, pitches that can be rented by the hour, and what happened in the matches.
CREATE TABLE football_goods (
  code text PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('ball','shirt','keeper','bib','shorts','socks','boots','gloves','band','wrist','bottle','bag')), name text NOT NULL, about text NOT NULL,
  price bigint NOT NULL CHECK (price > 0),                                                     -- cents to own it
  rent bigint CHECK (rent > 0), rent_minutes smallint CHECK (rent_minutes > 0), CHECK ((rent IS NULL) = (rent_minutes IS NULL)),   -- cents to borrow it, and for how long
  min_level smallint NOT NULL DEFAULT 1 CHECK (min_level BETWEEN 1 AND 20), sort_order smallint NOT NULL UNIQUE);

CREATE TABLE character_football_goods (
  character_id uuid NOT NULL REFERENCES characters(id), good_code text NOT NULL REFERENCES football_goods(code), owned boolean NOT NULL DEFAULT false, rented_until timestamptz,
  PRIMARY KEY (character_id, good_code), CHECK (owned OR rented_until IS NOT NULL));
CREATE INDEX ix_character_football_goods_good ON character_football_goods(good_code);
CREATE TABLE football_kits (
  character_id uuid PRIMARY KEY REFERENCES characters(id), items text[] NOT NULL DEFAULT '{}' CHECK (cardinality(items) <= 10), number smallint NOT NULL DEFAULT 10 CHECK (number BETWEEN 1 AND 99), updated_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE pitches (id smallint PRIMARY KEY, name text NOT NULL, about text NOT NULL);
CREATE TABLE pitch_rates (minutes smallint PRIMARY KEY CHECK (minutes > 0), price bigint NOT NULL CHECK (price > 0));
CREATE TABLE pitch_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pitch smallint NOT NULL REFERENCES pitches(id), character_id uuid NOT NULL REFERENCES characters(id),
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, CHECK (ends_at > starts_at), mode text NOT NULL CHECK (mode IN ('friendly','ai','pvp','training','free')), players smallint NOT NULL CHECK (players BETWEEN 1 AND 10),
  price bigint NOT NULL CHECK (price > 0), ledger_transaction_id uuid NOT NULL UNIQUE REFERENCES ledger_transactions(id), created_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz, refund_transaction_id uuid UNIQUE REFERENCES ledger_transactions(id),
  -- Nobody can rent a pitch that somebody else has at that time, whatever the program does.
  CONSTRAINT pitch_is_free EXCLUDE USING gist (int4range(pitch, pitch, '[]') WITH &&, tstzrange(starts_at, ends_at) WITH &&) WHERE (cancelled_at IS NULL));
CREATE INDEX ix_pitch_bookings_character ON pitch_bookings(character_id, starts_at);
CREATE INDEX ix_pitch_bookings_ends ON pitch_bookings(ends_at) WHERE cancelled_at IS NULL;

CREATE TABLE football_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pitch smallint NOT NULL REFERENCES pitches(id), mode text NOT NULL CHECK (mode IN ('friendly','ai','pvp')), level smallint NOT NULL CHECK (level BETWEEN 0 AND 2),
  booking_id uuid REFERENCES pitch_bookings(id), started_at timestamptz NOT NULL, ended_at timestamptz NOT NULL DEFAULT now(), seconds integer NOT NULL CHECK (seconds >= 0),
  score smallint[] NOT NULL CHECK (cardinality(score) = 2), spots smallint[] NOT NULL CHECK (cardinality(spots) = 2), winner smallint NOT NULL CHECK (winner BETWEEN -1 AND 1), possession smallint NOT NULL CHECK (possession BETWEEN 0 AND 100), goals jsonb NOT NULL DEFAULT '[]');
CREATE INDEX ix_football_matches_booking ON football_matches(booking_id);
CREATE INDEX ix_football_matches_pitch ON football_matches(pitch);
CREATE TABLE football_match_players (
  match_id uuid NOT NULL REFERENCES football_matches(id) ON DELETE CASCADE, place smallint NOT NULL CHECK (place BETWEEN 0 AND 9), team smallint NOT NULL CHECK (team IN (0,1)), character_id uuid REFERENCES characters(id), name text NOT NULL, number smallint NOT NULL,
  goals smallint NOT NULL, own_goals smallint NOT NULL, assists smallint NOT NULL, shots smallint NOT NULL, on_target smallint NOT NULL, passes smallint NOT NULL, accurate smallint NOT NULL, tackles smallint NOT NULL, blocks smallint NOT NULL, saves smallint NOT NULL, fouls smallint NOT NULL, best boolean NOT NULL DEFAULT false,
  PRIMARY KEY (match_id, place));
CREATE INDEX ix_football_match_players_character ON football_match_players(character_id) WHERE character_id IS NOT NULL;

INSERT INTO stat_definitions VALUES ('football_xp','skill','Kinh nghiệm bóng đá','stored','xp',0,10000000,0,'Đá hết trận, ghi bàn, kiến tạo','Không giảm','Cấp bóng đá và đồ mua được ở cửa hàng');
INSERT INTO character_stats(character_id, stat_key, value) SELECT c.id, 'football_xp', 0 FROM characters c ON CONFLICT DO NOTHING;

GRANT SELECT ON football_goods, character_football_goods, football_kits, pitches, pitch_rates, pitch_bookings, football_matches, football_match_players TO realm_app;
GRANT INSERT, UPDATE (owned, rented_until) ON character_football_goods TO realm_app;
GRANT INSERT, UPDATE (items, number, updated_at) ON football_kits TO realm_app;
GRANT INSERT, UPDATE (cancelled_at, refund_transaction_id) ON pitch_bookings TO realm_app;
GRANT INSERT ON football_matches, football_match_players TO realm_app;

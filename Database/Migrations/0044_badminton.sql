-- Badminton in the city park: rackets to buy or borrow, courts by the quarter of an hour, and the matches played.
CREATE TABLE badminton_rackets (
  code text PRIMARY KEY, name text NOT NULL, about text NOT NULL, price bigint CHECK (price > 0), rent bigint CHECK (rent > 0), rent_minutes smallint CHECK (rent_minutes > 0),
  power numeric(4,2) NOT NULL CHECK (power BETWEEN 0.5 AND 1.5), control numeric(4,2) NOT NULL CHECK (control BETWEEN 0.5 AND 1.5), color integer NOT NULL, sort_order smallint NOT NULL UNIQUE,
  CHECK (price IS NOT NULL OR rent IS NOT NULL), CHECK ((rent IS NULL) = (rent_minutes IS NULL)));
CREATE TABLE character_rackets (
  character_id uuid NOT NULL REFERENCES characters(id), racket_code text NOT NULL REFERENCES badminton_rackets(code), owned boolean NOT NULL DEFAULT false, rented_until timestamptz, in_use boolean NOT NULL DEFAULT false,
  PRIMARY KEY (character_id, racket_code), CHECK (owned OR rented_until IS NOT NULL));
CREATE INDEX ix_character_rackets_racket ON character_rackets(racket_code);

CREATE TABLE badminton_rates (minutes smallint PRIMARY KEY CHECK (minutes > 0), price bigint NOT NULL CHECK (price > 0));
CREATE TABLE badminton_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), court smallint NOT NULL CHECK (court BETWEEN 0 AND 1), character_id uuid NOT NULL REFERENCES characters(id), starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, CHECK (ends_at > starts_at),
  price bigint NOT NULL CHECK (price > 0), ledger_transaction_id uuid NOT NULL UNIQUE REFERENCES ledger_transactions(id), created_at timestamptz NOT NULL DEFAULT now(),
  -- Nobody can rent a court that somebody else has at that time, whatever the program does.
  CONSTRAINT badminton_court_is_free EXCLUDE USING gist (int4range(court, court, '[]') WITH &&, tstzrange(starts_at, ends_at) WITH &&));
CREATE INDEX ix_badminton_bookings_character ON badminton_bookings(character_id, starts_at);
CREATE INDEX ix_badminton_bookings_ends ON badminton_bookings(ends_at);

-- The second player is null when it was the computer; then level says how good it was.
CREATE TABLE badminton_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), court smallint NOT NULL CHECK (court BETWEEN 0 AND 1), character_a uuid NOT NULL REFERENCES characters(id), character_b uuid REFERENCES characters(id), name_a text NOT NULL, name_b text NOT NULL,
  level smallint CHECK (level BETWEEN 0 AND 2), CHECK ((character_b IS NULL) = (level IS NOT NULL)), CHECK (character_a <> character_b), points_to smallint NOT NULL, best_of smallint NOT NULL CHECK (best_of IN (1, 3)),
  score jsonb NOT NULL, winner smallint NOT NULL CHECK (winner IN (0, 1)), given_up boolean NOT NULL DEFAULT false, longest_rally smallint NOT NULL, seconds integer NOT NULL CHECK (seconds >= 0), ended_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_badminton_matches_a ON badminton_matches(character_a, ended_at DESC);
CREATE INDEX ix_badminton_matches_b ON badminton_matches(character_b, ended_at DESC) WHERE character_b IS NOT NULL;

INSERT INTO badminton_rackets VALUES
  ('vot_san','Vợt của sân','Vợt tập chắc tay, kèm một ống cầu. Chỉ cho thuê.',NULL,1500,30,1,1,14314586,1),
  ('vot_la','Vợt Lá Non','Nhẹ và cân, đặt cầu chính xác hơn.',45000,3000,30,0.97,1.15,8308579,2),
  ('vot_sam','Vợt Sấm Sét','Đầu vợt nặng, đập cầu mạnh hơn nhưng khó đặt hơn.',60000,3500,30,1.15,0.95,11045088,3),
  ('vot_nova','Vợt Nova Pro','Vợt thi đấu, mạnh và chuẩn hơn vợt của sân.',120000,NULL,NULL,1.1,1.12,16761421,4);
INSERT INTO badminton_rates VALUES (15,3000),(30,5000),(60,9000);

INSERT INTO stat_definitions VALUES ('badminton_xp','skill','Kinh nghiệm cầu lông','stored','xp',0,10000000,0,'Đánh hết trận, thắng trận','Không giảm','Cấp cầu lông');
INSERT INTO character_stats(character_id, stat_key, value) SELECT c.id, 'badminton_xp', 0 FROM characters c ON CONFLICT DO NOTHING;

GRANT SELECT ON badminton_rackets, character_rackets, badminton_rates, badminton_bookings, badminton_matches TO realm_app;
GRANT INSERT, UPDATE (owned, rented_until, in_use) ON character_rackets TO realm_app;
GRANT INSERT ON badminton_bookings, badminton_matches TO realm_app;

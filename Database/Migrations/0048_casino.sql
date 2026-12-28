-- The casino. Its chips are a toy: they are handed out free, and there is no way from money or diamonds to chips or back.
CREATE TABLE casino_chips (character_id uuid PRIMARY KEY REFERENCES characters(id), balance bigint NOT NULL DEFAULT 0 CHECK (balance >= 0), gifted_on date);
-- Every round that was played. payout stays empty while cards are still on the table.
CREATE TABLE casino_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), character_id uuid NOT NULL REFERENCES characters(id), key text NOT NULL, game text NOT NULL CHECK (game IN ('slot','roulette','dice','blackjack','poker')),
  bet bigint NOT NULL CHECK (bet > 0), payout bigint CHECK (payout >= 0), detail jsonb NOT NULL DEFAULT '{}', played_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, UNIQUE (character_id, key));
CREATE INDEX ix_casino_rounds_character ON casino_rounds(character_id, played_at DESC);
CREATE INDEX ix_casino_rounds_open ON casino_rounds(id) WHERE payout IS NULL;
GRANT SELECT, INSERT ON casino_chips, casino_rounds TO realm_app;
GRANT UPDATE (balance, gifted_on) ON casino_chips TO realm_app;
GRANT UPDATE (bet, payout, detail, finished_at) ON casino_rounds TO realm_app;

-- Health was a number nobody used. It now falls when somebody goes hungry, thirsty, unwashed, sad or exhausted, and a doctor brings it back.
CREATE TABLE checkups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), character_id uuid NOT NULL REFERENCES characters(id), at timestamptz NOT NULL DEFAULT now(),
  periodic boolean NOT NULL, price bigint NOT NULL CHECK (price >= 0), before_value integer NOT NULL CHECK (before_value BETWEEN 0 AND 100), after_value integer NOT NULL CHECK (after_value BETWEEN 0 AND 100),
  pulse integer NOT NULL, systolic integer NOT NULL, diastolic integer NOT NULL, findings text[] NOT NULL DEFAULT '{}',
  ledger_transaction_id uuid REFERENCES ledger_transactions(id), CHECK ((price = 0) = (ledger_transaction_id IS NULL)));
CREATE INDEX ix_checkups_character ON checkups(character_id, at DESC);
CREATE INDEX ix_checkups_ledger ON checkups(ledger_transaction_id) WHERE ledger_transaction_id IS NOT NULL;
GRANT SELECT, INSERT ON checkups TO realm_app;

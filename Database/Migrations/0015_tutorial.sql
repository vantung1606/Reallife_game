-- The guided first days. Which missions exist is defined in code; this is only how far each character has come.
CREATE TABLE tutorial_progress (
  character_id uuid PRIMARY KEY REFERENCES characters(id),
  mission smallint NOT NULL DEFAULT 1 CHECK (mission BETWEEN 1 AND 31),
  step smallint NOT NULL DEFAULT 0 CHECK (step >= 0),
  done integer NOT NULL DEFAULT 0 CHECK (done >= 0),        -- one bit for each finished mission
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','skipped','finished')),
  started_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

-- Small rewards from the city. The ledger's idempotency key (one per account and mission) pays each of them once.
ALTER TABLE ledger_transactions DROP CONSTRAINT ledger_transactions_kind_check;
ALTER TABLE ledger_transactions ADD CONSTRAINT ledger_transactions_kind_check CHECK (kind IN
  ('starting_grant','transfer','property_sale','salary','tax','fine','fine_refund','loan','loan_payment','interest','deposit','withdrawal','rent','purchase','reward'));

GRANT SELECT, INSERT ON tutorial_progress TO realm_app;
GRANT UPDATE (mission, step, done, status, updated_at) ON tutorial_progress TO realm_app;

-- A path of ten chapters leads a player from the first day to planning the city. Rewards of a day and of a chapter are kept here or in the ledger, so nothing pays twice.
CREATE TABLE path_steps (
  character_id uuid NOT NULL REFERENCES characters(id), code text NOT NULL CHECK (length(code) BETWEEN 2 AND 40), ledger_transaction_id uuid NOT NULL UNIQUE REFERENCES ledger_transactions(id),
  reached_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (character_id, code));
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON path_steps FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- The chief architect may sign one open proposal a day; it is then carried out without waiting for the vote.
CREATE TABLE plan_signatures (
  proposal_id uuid PRIMARY KEY REFERENCES city_proposals(id), character_id uuid NOT NULL REFERENCES characters(id), day date NOT NULL, signed_at timestamptz NOT NULL DEFAULT now(), UNIQUE (character_id, day));
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON plan_signatures FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Three tasks a day give a few diamonds on top.
ALTER TABLE gem_entries DROP CONSTRAINT gem_entries_kind_check, ADD CONSTRAINT gem_entries_kind_check CHECK (kind IN ('weekly','daily','top_up','exchange','outfit'));
DO $$ DECLARE c text; BEGIN
  SELECT conname INTO STRICT c FROM pg_constraint WHERE conrelid = 'gem_entries'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%amount > 0%=%';
  EXECUTE format('ALTER TABLE gem_entries DROP CONSTRAINT %I', c); END $$;
ALTER TABLE gem_entries ADD CONSTRAINT ck_gem_direction CHECK ((amount > 0) = (kind IN ('weekly','daily','top_up')));

GRANT SELECT, INSERT ON path_steps, plan_signatures TO realm_app;

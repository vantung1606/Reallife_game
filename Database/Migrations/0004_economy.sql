-- All money is bigint in RC cents (100 = 1 RC). Double-entry: every transaction sums to zero.
CREATE TABLE businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name citext NOT NULL UNIQUE,
  founder_character_id uuid NOT NULL REFERENCES characters(id), industry text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','closed')),
  created_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz);
CREATE INDEX ix_businesses_founder ON businesses(founder_character_id);
CREATE TABLE ledger_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('wallet','bank','treasury','issuance','bank_reserve')),
  code text UNIQUE,
  character_id uuid REFERENCES characters(id), business_id uuid REFERENCES businesses(id),
  balance bigint NOT NULL DEFAULT 0,
  min_balance bigint NOT NULL DEFAULT 0 CHECK (min_balance <= 0),   -- the issuance account's floor caps money supply
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_sufficient_funds CHECK (balance >= min_balance),
  CHECK (num_nonnulls(code, character_id, business_id) = 1),
  CHECK ((kind IN ('wallet','bank')) = (code IS NULL)),
  CHECK (min_balance = 0 OR kind = 'issuance'));
CREATE INDEX ix_ledger_accounts_character ON ledger_accounts(character_id);
CREATE INDEX ix_ledger_accounts_business ON ledger_accounts(business_id);
CREATE TABLE ledger_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('starting_grant','transfer','property_sale','salary','tax','fine','fine_refund','loan','loan_payment','interest','deposit','withdrawal','rent','purchase')),
  idempotency_scope text NOT NULL, idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 100),
  actor_user_id uuid REFERENCES users(id), description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (idempotency_scope, idempotency_key));
CREATE INDEX ix_ledger_tx_actor ON ledger_transactions(actor_user_id);
CREATE TABLE ledger_entries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transaction_id uuid NOT NULL REFERENCES ledger_transactions(id),
  account_id uuid NOT NULL REFERENCES ledger_accounts(id),
  amount bigint NOT NULL CHECK (amount <> 0), balance_after bigint NOT NULL,
  UNIQUE (transaction_id, account_id));
CREATE INDEX ix_ledger_entries_account ON ledger_entries(account_id, id DESC);

-- Balances change only here. The API role has no UPDATE right on ledger_accounts.
CREATE FUNCTION apply_ledger_entry() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = realm, pg_temp AS $$
BEGIN
  UPDATE ledger_accounts SET balance = balance + NEW.amount WHERE id = NEW.account_id RETURNING balance INTO NEW.balance_after;
  RETURN NEW;
END $$;
CREATE TRIGGER t_apply BEFORE INSERT ON ledger_entries FOR EACH ROW EXECUTE FUNCTION apply_ledger_entry();
CREATE FUNCTION check_ledger_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE tx uuid := CASE WHEN TG_TABLE_NAME='ledger_entries' THEN (to_jsonb(NEW)->>'transaction_id')::uuid ELSE (to_jsonb(NEW)->>'id')::uuid END;
        total numeric; n int;
BEGIN
  SELECT coalesce(sum(amount),0), count(*) INTO total, n FROM ledger_entries WHERE transaction_id = tx;
  IF total <> 0 OR n < 2 THEN
    RAISE EXCEPTION 'ledger transaction % is unbalanced (sum %, % entries)', tx, total, n USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER t_balanced AFTER INSERT ON ledger_entries DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_ledger_balanced();
CREATE CONSTRAINT TRIGGER t_balanced AFTER INSERT ON ledger_transactions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_ledger_balanced();
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON ledger_entries FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON ledger_transactions FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE TABLE wallets (
  character_id uuid PRIMARY KEY REFERENCES characters(id),
  ledger_account_id uuid NOT NULL UNIQUE REFERENCES ledger_accounts(id));
CREATE TABLE bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_number text NOT NULL UNIQUE,
  ledger_account_id uuid NOT NULL UNIQUE REFERENCES ledger_accounts(id),
  type text NOT NULL CHECK (type IN ('checking','savings')),
  interest_rate_bps int NOT NULL DEFAULT 0 CHECK (interest_rate_bps BETWEEN 0 AND 2000),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','frozen','closed')),
  opened_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE bank_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bank_account_id uuid NOT NULL REFERENCES bank_accounts(id),
  ledger_transaction_id uuid NOT NULL REFERENCES ledger_transactions(id),
  type text NOT NULL CHECK (type IN ('deposit','withdrawal','transfer','interest','loan')),
  created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_bank_tx_account ON bank_transactions(bank_account_id, created_at DESC);
CREATE INDEX ix_bank_tx_ledger ON bank_transactions(ledger_transaction_id);
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON bank_transactions FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TABLE employment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), character_id uuid NOT NULL REFERENCES characters(id),
  business_id uuid REFERENCES businesses(id),   -- NULL = city employer
  job_title text NOT NULL, level smallint NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 50),
  hourly_wage bigint NOT NULL CHECK (hourly_wage > 0),
  started_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz, CHECK (ended_at >= started_at));
CREATE INDEX ix_employment_character ON employment(character_id) WHERE ended_at IS NULL;
CREATE INDEX ix_employment_business ON employment(business_id) WHERE ended_at IS NULL;
CREATE TABLE salaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employment_id uuid NOT NULL REFERENCES employment(id),
  period_start timestamptz NOT NULL, period_end timestamptz NOT NULL,
  gross bigint NOT NULL CHECK (gross > 0), tax bigint NOT NULL CHECK (tax BETWEEN 0 AND gross),
  ledger_transaction_id uuid NOT NULL UNIQUE REFERENCES ledger_transactions(id),
  UNIQUE (employment_id, period_start), CHECK (period_end > period_start));
CREATE TABLE taxes (
  code text PRIMARY KEY, name text NOT NULL, rate_bps int NOT NULL CHECK (rate_bps BETWEEN 0 AND 5000),
  updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), borrower_character_id uuid NOT NULL REFERENCES characters(id),
  principal bigint NOT NULL CHECK (principal > 0), outstanding bigint NOT NULL CHECK (outstanding >= 0),
  interest_rate_bps int NOT NULL CHECK (interest_rate_bps BETWEEN 0 AND 5000),
  disbursement_transaction_id uuid NOT NULL UNIQUE REFERENCES ledger_transactions(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','repaid','defaulted')),
  due_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'repaid') = (outstanding = 0)));
CREATE INDEX ix_loans_borrower ON loans(borrower_character_id);
CREATE VIEW money_supply AS SELECT -balance AS issued_cents, -min_balance AS cap_cents FROM ledger_accounts WHERE code = 'ISSUANCE';

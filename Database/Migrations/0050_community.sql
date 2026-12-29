-- Clubs with a purse and a chat, a market between players, weekly rankings with prizes, savings and loans.
ALTER TABLE organizations ADD COLUMN emblem smallint NOT NULL DEFAULT 0 CHECK (emblem BETWEEN 0 AND 11), ADD COLUMN is_open boolean NOT NULL DEFAULT true, ADD CONSTRAINT ck_club_name CHECK (length(name::text) BETWEEN 3 AND 28), ADD CONSTRAINT ck_club_purpose CHECK (length(purpose) <= 160);
-- Nobody is in two clubs, and a club has one leader.
CREATE UNIQUE INDEX ux_club_of_character ON organization_members(character_id);
CREATE UNIQUE INDEX ux_club_leader ON organization_members(organization_id) WHERE role = 'leader';
CREATE TABLE club_waiting (organization_id uuid NOT NULL REFERENCES organizations(id), character_id uuid NOT NULL REFERENCES characters(id), asked_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (organization_id, character_id));
CREATE INDEX ix_club_waiting_character ON club_waiting(character_id);
ALTER TABLE ledger_accounts ADD COLUMN organization_id uuid UNIQUE REFERENCES organizations(id), DROP CONSTRAINT ledger_accounts_check, DROP CONSTRAINT ledger_accounts_check1, DROP CONSTRAINT ledger_accounts_kind_check;
ALTER TABLE ledger_accounts ADD CONSTRAINT ledger_accounts_check CHECK (num_nonnulls(code, character_id, business_id, organization_id) = 1), ADD CONSTRAINT ledger_accounts_check1 CHECK ((kind IN ('wallet','bank','business','club')) = (code IS NULL)),
  ADD CONSTRAINT ledger_accounts_kind_check CHECK (kind IN ('wallet','bank','treasury','issuance','bank_reserve','business','club')), ADD CONSTRAINT ck_club_account CHECK ((kind = 'club') = (organization_id IS NOT NULL));
CREATE TABLE room_reads (character_id uuid NOT NULL REFERENCES characters(id), channel text NOT NULL, last_read bigint NOT NULL, PRIMARY KEY (character_id, channel));

-- The market. What is offered has left the seller's bag, so it cannot be used or sold twice.
CREATE TABLE market_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), seller_id uuid NOT NULL REFERENCES characters(id), kind text NOT NULL CHECK (kind IN ('goods','fish','farm')), code text NOT NULL, quality smallint NOT NULL DEFAULT 1 CHECK (quality BETWEEN 1 AND 3), fish_id uuid REFERENCES fish_catches(id),
  quantity smallint NOT NULL CHECK (quantity BETWEEN 1 AND 50), price bigint NOT NULL CHECK (price >= 0), for_id uuid REFERENCES characters(id), status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','sold','cancelled','gift')), buyer_id uuid REFERENCES characters(id), key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz, UNIQUE (seller_id, key), CHECK ((kind = 'fish') = (fish_id IS NOT NULL)), CHECK ((status = 'open') = (closed_at IS NULL)), CHECK ((status IN ('sold','gift')) = (buyer_id IS NOT NULL)));
CREATE INDEX ix_market_open ON market_offers(created_at DESC) WHERE status = 'open';
CREATE INDEX ix_market_seller ON market_offers(seller_id, created_at DESC);
CREATE UNIQUE INDEX ux_market_fish ON market_offers(fish_id) WHERE status = 'open';
-- A fish may change hands; rankings go by whoever caught it.
ALTER TABLE fish_catches ADD COLUMN caught_by uuid REFERENCES characters(id), DROP CONSTRAINT fish_catches_left_as_check;
UPDATE fish_catches SET caught_by = character_id;
ALTER TABLE fish_catches ADD CONSTRAINT fish_catches_left_as_check CHECK (left_as IN ('sold','released','offered'));
CREATE FUNCTION stamp_catcher() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.caught_by := NEW.character_id; RETURN NEW; END $$;
CREATE TRIGGER t_catcher BEFORE INSERT ON fish_catches FOR EACH ROW EXECUTE FUNCTION stamp_catcher();
CREATE INDEX ix_catches_week ON fish_catches(caught_at, weight_g DESC);

CREATE TABLE weekly_prizes (week date NOT NULL, board text NOT NULL, place smallint NOT NULL CHECK (place BETWEEN 1 AND 3), character_id uuid NOT NULL REFERENCES characters(id), score bigint NOT NULL, amount bigint NOT NULL CHECK (amount > 0), paid_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (week, board, place));
CREATE TABLE weekly_closed (week date PRIMARY KEY);

ALTER TABLE bank_accounts ADD COLUMN interest_since timestamptz;
CREATE UNIQUE INDEX ux_savings_of_character ON bank_accounts(character_id) WHERE type = 'savings';
CREATE UNIQUE INDEX ux_loan_open ON loans(borrower_character_id) WHERE status <> 'repaid';

GRANT SELECT, INSERT ON organizations, organization_members, club_waiting, room_reads, market_offers, weekly_prizes, weekly_closed TO realm_app;
GRANT UPDATE (purpose, emblem, is_open, dissolved_at, name) ON organizations TO realm_app;
GRANT UPDATE (role), DELETE ON organization_members TO realm_app;
GRANT DELETE ON club_waiting TO realm_app;
GRANT UPDATE (last_read) ON room_reads TO realm_app;
GRANT UPDATE (status, buyer_id, closed_at) ON market_offers TO realm_app;
GRANT UPDATE (character_id, left_at, left_as) ON fish_catches TO realm_app;
GRANT INSERT (kind, organization_id) ON ledger_accounts TO realm_app;
GRANT INSERT (ledger_account_id, type, character_id, interest_since) ON bank_accounts TO realm_app;
GRANT UPDATE (interest_since) ON bank_accounts TO realm_app;
GRANT INSERT ON loans TO realm_app;
GRANT UPDATE (outstanding, status) ON loans TO realm_app;

-- Shops and cafés that players run, in a building of their own or in one leased from the city.
ALTER TABLE businesses
  ADD COLUMN parcel_id uuid REFERENCES land_parcels(id), ADD COLUMN style text CHECK (style IN ('cafe','shop')), ADD COLUMN leased boolean NOT NULL DEFAULT false,
  ADD COLUMN staff smallint NOT NULL DEFAULT 0 CHECK (staff BETWEEN 0 AND 4), ADD COLUMN paid_day integer NOT NULL DEFAULT 0, ADD COLUMN close_reason text NOT NULL DEFAULT '',
  ADD CONSTRAINT ck_business_place CHECK (status <> 'active' OR parcel_id IS NOT NULL AND style IS NOT NULL);
CREATE UNIQUE INDEX ux_businesses_place ON businesses(parcel_id) WHERE status = 'active';
-- A name is free again once its shop has closed.
ALTER TABLE businesses DROP CONSTRAINT businesses_name_key;
CREATE UNIQUE INDEX ux_businesses_name ON businesses(name) WHERE status = 'active';

ALTER TABLE ledger_accounts DROP CONSTRAINT ledger_accounts_kind_check, ADD CONSTRAINT ledger_accounts_kind_check CHECK (kind IN ('wallet','bank','treasury','issuance','bank_reserve','business')),
  DROP CONSTRAINT ledger_accounts_check1, ADD CONSTRAINT ledger_accounts_check1 CHECK ((kind IN ('wallet','bank','business')) = (code IS NULL)),
  ADD CONSTRAINT ck_business_account CHECK ((kind = 'business') = (business_id IS NOT NULL));
DROP INDEX ix_ledger_accounts_business;
CREATE UNIQUE INDEX ux_ledger_accounts_business ON ledger_accounts(business_id) WHERE business_id IS NOT NULL;
ALTER TABLE ledger_transactions DROP CONSTRAINT ledger_transactions_kind_check, ADD CONSTRAINT ledger_transactions_kind_check CHECK (kind IN ('starting_grant','transfer','property_sale','salary','tax','fine','fine_refund','loan','loan_payment','interest','deposit','withdrawal','rent','purchase','reward','vehicle_sale','resale','construction','business'));

CREATE TABLE business_goods (
  business_id uuid NOT NULL REFERENCES businesses(id), good_code text NOT NULL REFERENCES goods(code),
  price bigint NOT NULL CHECK (price BETWEEN 1 AND 100000), stock integer NOT NULL DEFAULT 0 CHECK (stock BETWEEN 0 AND 500), PRIMARY KEY (business_id, good_code));
CREATE INDEX ix_business_goods_code ON business_goods(good_code);
CREATE TABLE business_days (
  business_id uuid NOT NULL REFERENCES businesses(id), day integer NOT NULL,
  revenue bigint NOT NULL DEFAULT 0, goods_cost bigint NOT NULL DEFAULT 0, wages bigint NOT NULL DEFAULT 0, lease bigint NOT NULL DEFAULT 0,
  customers integer NOT NULL DEFAULT 0, missed integer NOT NULL DEFAULT 0, PRIMARY KEY (business_id, day));

GRANT INSERT, UPDATE (leased, status, closed_at, staff, paid_day, close_reason) ON businesses TO realm_app;
GRANT SELECT, INSERT, DELETE, UPDATE (price, stock) ON business_goods TO realm_app;
GRANT SELECT, INSERT, UPDATE (revenue, goods_cost, wages, lease, customers, missed) ON business_days TO realm_app;

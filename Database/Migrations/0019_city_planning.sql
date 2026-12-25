-- City planning: what players and the city build on whole plots, what every ward has, and how changes are decided together.

-- The building the city was founded with follows from the first zone, so changing the zone must not change what stands there.
ALTER TABLE land_parcels ADD COLUMN founded_as text REFERENCES zoning_rules(code);
UPDATE land_parcels SET founded_as = zoning_code;
ALTER TABLE land_parcels ALTER COLUMN founded_as SET NOT NULL;
CREATE INDEX ix_parcels_founded ON land_parcels(founded_as);
-- A parcel inserted without it is founded with the zone it has.
CREATE FUNCTION found_parcel() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.founded_as := coalesce(NEW.founded_as, NEW.zoning_code); RETURN NEW; END $$;
CREATE TRIGGER t_found BEFORE INSERT ON land_parcels FOR EACH ROW EXECUTE FUNCTION found_parcel();

ALTER TABLE zoning_rules ADD COLUMN about text NOT NULL DEFAULT '', ADD COLUMN value_pct smallint NOT NULL DEFAULT 100 CHECK (value_pct BETWEEN 10 AND 500), ADD COLUMN sort_order smallint NOT NULL DEFAULT 0;

-- A building on a plot, from the first day of work until something else replaces it.
CREATE TABLE developments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_id uuid NOT NULL REFERENCES land_parcels(id),
  character_id uuid REFERENCES characters(id),            -- NULL: built by the city
  type_code text NOT NULL, floors smallint NOT NULL CHECK (floors BETWEEN 0 AND 80),
  footprint box NOT NULL, price bigint NOT NULL CHECK (price >= 0), reason text NOT NULL DEFAULT '',
  started_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz NOT NULL, finished_at timestamptz, replaced_at timestamptz,
  CHECK (ends_at >= started_at), CHECK (replaced_at IS NULL OR finished_at IS NOT NULL));
CREATE UNIQUE INDEX ux_developments_open ON developments(parcel_id) WHERE finished_at IS NULL;
CREATE UNIQUE INDEX ux_developments_standing ON developments(parcel_id) WHERE finished_at IS NOT NULL AND replaced_at IS NULL;
CREATE INDEX ix_developments_character ON developments(character_id);

CREATE TABLE rent_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parcel_id uuid NOT NULL REFERENCES land_parcels(id), character_id uuid NOT NULL REFERENCES characters(id),
  amount bigint NOT NULL CHECK (amount > 0), ledger_transaction_id uuid NOT NULL UNIQUE REFERENCES ledger_transactions(id), collected_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_rent_parcel ON rent_collections(parcel_id, collected_at DESC);
CREATE INDEX ix_rent_character ON rent_collections(character_id);
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON rent_collections FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE TABLE ward_states (ward_id uuid PRIMARY KEY REFERENCES wards(id), population int NOT NULL CHECK (population >= 0), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE ward_services (ward_id uuid NOT NULL REFERENCES wards(id), service text NOT NULL CHECK (service IN ('power','water','drainage','waste','internet','lighting')), level smallint NOT NULL CHECK (level BETWEEN 0 AND 20), PRIMARY KEY (ward_id, service));
CREATE TABLE city_days (day int PRIMARY KEY CHECK (day > 0), population int NOT NULL, housing int NOT NULL, jobs int NOT NULL, quality numeric(4,3) NOT NULL, treasury bigint NOT NULL, ended_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE city_news (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, body text NOT NULL, parcel_id uuid REFERENCES land_parcels(id), created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_city_news_parcel ON city_news(parcel_id);

-- Changes that touch everybody are proposed, voted on, and only then carried out.
CREATE TABLE city_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('rezone','public','service')),
  character_id uuid REFERENCES characters(id),            -- NULL: the city's planning office
  ward_id uuid NOT NULL REFERENCES wards(id), parcel_id uuid REFERENCES land_parcels(id),
  plan jsonb NOT NULL, title text NOT NULL, reason text NOT NULL DEFAULT '' CHECK (length(reason) <= 300),
  cost bigint NOT NULL DEFAULT 0 CHECK (cost >= 0), residents_yes smallint NOT NULL CHECK (residents_yes BETWEEN 0 AND 20),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','accepted','rejected','vetoed','failed')), outcome text NOT NULL DEFAULT '',
  opened_at timestamptz NOT NULL DEFAULT now(), closes_at timestamptz NOT NULL, decided_at timestamptz,
  CHECK (closes_at > opened_at), CHECK ((status = 'open') = (decided_at IS NULL)), CHECK ((kind = 'service') = (parcel_id IS NULL)));
CREATE UNIQUE INDEX ux_proposals_parcel ON city_proposals(parcel_id) WHERE status = 'open';
CREATE UNIQUE INDEX ux_proposals_service ON city_proposals(ward_id, (plan ->> 'service')) WHERE status = 'open' AND kind = 'service';
CREATE INDEX ix_proposals_ward ON city_proposals(ward_id);
CREATE INDEX ix_proposals_character ON city_proposals(character_id);
-- One vote per USER (not per character), as in elections.
CREATE TABLE proposal_votes (
  proposal_id uuid NOT NULL REFERENCES city_proposals(id), user_id uuid NOT NULL REFERENCES users(id), in_favour boolean NOT NULL, cast_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (proposal_id, user_id));
CREATE INDEX ix_proposal_votes_user ON proposal_votes(user_id);
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON proposal_votes FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

ALTER TABLE ledger_transactions DROP CONSTRAINT ledger_transactions_kind_check;
ALTER TABLE ledger_transactions ADD CONSTRAINT ledger_transactions_kind_check CHECK (kind IN
  ('starting_grant','transfer','property_sale','salary','tax','fine','fine_refund','loan','loan_payment','interest','deposit','withdrawal','rent','purchase','reward','vehicle_sale','resale','construction'));

GRANT SELECT ON developments, rent_collections, ward_states, ward_services, city_days, city_news, city_proposals, proposal_votes TO realm_app;
GRANT INSERT (parcel_id, character_id, type_code, floors, footprint, price, reason, ends_at), UPDATE (finished_at, replaced_at) ON developments TO realm_app;
GRANT INSERT ON rent_collections, city_days, proposal_votes TO realm_app;
GRANT INSERT, UPDATE (population, updated_at) ON ward_states TO realm_app;
GRANT INSERT, UPDATE (level) ON ward_services TO realm_app;
GRANT INSERT (body, parcel_id) ON city_news TO realm_app;
GRANT INSERT (kind, character_id, ward_id, parcel_id, plan, title, reason, cost, residents_yes, closes_at), UPDATE (status, outcome, decided_at) ON city_proposals TO realm_app;
GRANT UPDATE (zoning_code) ON land_parcels TO realm_app;
GRANT UPDATE (price) ON property_listings TO realm_app;

CREATE TABLE zoning_rules (
  code text PRIMARY KEY, name text NOT NULL,
  land_type text NOT NULL CHECK (land_type IN ('residential','commercial','industrial','agricultural','public')),
  max_floors smallint NOT NULL CHECK (max_floors BETWEEN 0 AND 80),
  max_coverage_pct smallint NOT NULL CHECK (max_coverage_pct BETWEEN 0 AND 100),
  is_tradable boolean NOT NULL);
CREATE TABLE land_parcels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_code text NOT NULL UNIQUE CHECK (parcel_code ~ '^NVC-D[0-9]{2}-W[0-9]{2}-[0-9]{6}$'),
  display_name text, location_id uuid NOT NULL UNIQUE REFERENCES locations(id),
  bounds box NOT NULL, area_m2 numeric(12,2) NOT NULL CHECK (area_m2 > 0),
  zoning_code text NOT NULL REFERENCES zoning_rules(code),
  reference_price bigint NOT NULL CHECK (reference_price > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','frozen')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (abs(area(bounds)::numeric - area_m2) < 0.5),
  CONSTRAINT ex_parcels_no_overlap EXCLUDE USING gist (bounds WITH &&));
CREATE INDEX ix_parcels_zoning ON land_parcels(zoning_code);
CREATE FUNCTION protect_parcel() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW.id <> OLD.id OR NEW.parcel_code <> OLD.parcel_code
     OR NEW.location_id <> OLD.location_id OR NOT (NEW.bounds ~= OLD.bounds) OR NEW.area_m2 <> OLD.area_m2 THEN
    RAISE EXCEPTION 'parcel identity and geometry are immutable' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER t_protect BEFORE UPDATE OR DELETE ON land_parcels FOR EACH ROW EXECUTE FUNCTION protect_parcel();

CREATE TABLE parcel_ownership (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parcel_id uuid NOT NULL REFERENCES land_parcels(id),
  owner_type text NOT NULL CHECK (owner_type IN ('government','character','business')),
  character_id uuid REFERENCES characters(id), business_id uuid REFERENCES businesses(id),
  acquired_at timestamptz NOT NULL DEFAULT now(), released_at timestamptz,
  UNIQUE (id, parcel_id),
  CHECK (released_at >= acquired_at),
  CHECK ((owner_type='character') = (character_id IS NOT NULL) AND (owner_type='business') = (business_id IS NOT NULL)));
CREATE UNIQUE INDEX ux_parcel_current_owner ON parcel_ownership(parcel_id) WHERE released_at IS NULL;
CREATE INDEX ix_ownership_parcel ON parcel_ownership(parcel_id, acquired_at DESC);
CREATE INDEX ix_ownership_character ON parcel_ownership(character_id) WHERE released_at IS NULL;
CREATE INDEX ix_ownership_business ON parcel_ownership(business_id) WHERE released_at IS NULL;
CREATE FUNCTION protect_ownership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR OLD.released_at IS NOT NULL OR NEW.released_at IS NULL
     OR (to_jsonb(NEW) - 'released_at') <> (to_jsonb(OLD) - 'released_at') THEN
    RAISE EXCEPTION 'ownership history is immutable; only an open record can be released' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER t_protect BEFORE UPDATE OR DELETE ON parcel_ownership FOR EACH ROW EXECUTE FUNCTION protect_ownership();
-- At commit every parcel must still have exactly one current owner.
CREATE FUNCTION check_parcel_owned() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p uuid := CASE WHEN TG_TABLE_NAME='land_parcels' THEN (to_jsonb(NEW)->>'id')::uuid ELSE (to_jsonb(NEW)->>'parcel_id')::uuid END;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM parcel_ownership WHERE parcel_id = p AND released_at IS NULL) THEN
    RAISE EXCEPTION 'parcel % would have no owner', p USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER t_owned AFTER INSERT ON land_parcels DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_parcel_owned();
CREATE CONSTRAINT TRIGGER t_owned AFTER UPDATE ON parcel_ownership DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_parcel_owned();

CREATE SEQUENCE certificate_number_seq;
CREATE TABLE property_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_number text NOT NULL UNIQUE DEFAULT 'GCN-' || lpad(nextval('certificate_number_seq')::text, 9, '0'),
  ownership_id uuid NOT NULL UNIQUE REFERENCES parcel_ownership(id),
  issued_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz);
CREATE TABLE property_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parcel_id uuid NOT NULL, ownership_id uuid NOT NULL,
  price bigint NOT NULL CHECK (price BETWEEN 100 AND 1000000000000),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','sold','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz,
  FOREIGN KEY (ownership_id, parcel_id) REFERENCES parcel_ownership(id, parcel_id),
  CHECK ((status='active') = (closed_at IS NULL)));
CREATE UNIQUE INDEX ux_listing_active ON property_listings(parcel_id) WHERE status = 'active';
CREATE INDEX ix_listings_ownership ON property_listings(ownership_id);
CREATE TABLE property_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parcel_id uuid NOT NULL REFERENCES land_parcels(id),
  type text NOT NULL CHECK (type IN ('sale','gift','inheritance','court_order')),
  from_ownership_id uuid NOT NULL UNIQUE, to_ownership_id uuid NOT NULL UNIQUE,
  listing_id uuid UNIQUE REFERENCES property_listings(id),
  price bigint NOT NULL CHECK (price >= 0), tax bigint NOT NULL CHECK (tax BETWEEN 0 AND price),
  ledger_transaction_id uuid UNIQUE REFERENCES ledger_transactions(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (from_ownership_id, parcel_id) REFERENCES parcel_ownership(id, parcel_id),
  FOREIGN KEY (to_ownership_id, parcel_id) REFERENCES parcel_ownership(id, parcel_id),
  CHECK (from_ownership_id <> to_ownership_id),
  CHECK (type <> 'sale' OR (ledger_transaction_id IS NOT NULL AND listing_id IS NOT NULL AND price > 0)));
CREATE INDEX ix_property_tx_parcel ON property_transactions(parcel_id, created_at DESC);
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON property_transactions FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TABLE property_leases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parcel_id uuid NOT NULL REFERENCES land_parcels(id),
  tenant_character_id uuid NOT NULL REFERENCES characters(id), monthly_rent bigint NOT NULL CHECK (monthly_rent > 0),
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended','terminated')), CHECK (ends_at > starts_at));
CREATE UNIQUE INDEX ux_lease_active ON property_leases(parcel_id) WHERE status = 'active';
CREATE INDEX ix_lease_tenant ON property_leases(tenant_character_id);
CREATE TABLE inheritance_designations (
  character_id uuid PRIMARY KEY REFERENCES characters(id), heir_character_id uuid NOT NULL REFERENCES characters(id),
  updated_at timestamptz NOT NULL DEFAULT now(), CHECK (character_id <> heir_character_id));
CREATE INDEX ix_inheritance_heir ON inheritance_designations(heir_character_id);
CREATE TABLE building_permits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parcel_id uuid NOT NULL REFERENCES land_parcels(id),
  applicant_character_id uuid NOT NULL REFERENCES characters(id), floors smallint NOT NULL CHECK (floors > 0),
  coverage_pct smallint NOT NULL CHECK (coverage_pct BETWEEN 1 AND 100),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired')),
  created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz);
CREATE INDEX ix_permits_parcel ON building_permits(parcel_id);
CREATE INDEX ix_permits_applicant ON building_permits(applicant_character_id);

-- City -> District -> Ward -> Street -> Location (house number) -> Parcel. IDs never change; names may.
CREATE TABLE cities (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL);
CREATE TABLE districts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), city_id uuid NOT NULL REFERENCES cities(id),
  code text NOT NULL UNIQUE, name text NOT NULL, character text NOT NULL, UNIQUE (city_id, name));
CREATE TABLE wards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), district_id uuid NOT NULL REFERENCES districts(id),
  code text NOT NULL UNIQUE, name text NOT NULL, bounds box NOT NULL, UNIQUE (district_id, name));
CREATE TABLE streets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ward_id uuid NOT NULL REFERENCES wards(id),
  code text NOT NULL UNIQUE, name text NOT NULL, centerline lseg NOT NULL,
  width_m numeric(5,2) NOT NULL CHECK (width_m > 0), UNIQUE (ward_id, name));
CREATE TABLE locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), street_id uuid NOT NULL REFERENCES streets(id),
  house_number text NOT NULL CHECK (house_number ~ '^[0-9]+[A-Z]?$'),
  place_name text, kind text NOT NULL DEFAULT 'lot' CHECK (kind IN
   ('lot','home','apartment','mall','shop','restaurant','cafe','office','hospital','police','military','school',
    'industrial','farm','parking','bus_station','park','fire_station','court','city_hall','land_registry','bank','post_office','utility')),
  position point NOT NULL,          -- metres, NOVA CITY local space (Unity X, Z)
  search_text text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (street_id, house_number));
CREATE INDEX ix_locations_search ON locations USING gin (search_text public.gin_trgm_ops);
CREATE INDEX ix_locations_position ON locations USING gist (position);
CREATE TABLE address_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL CHECK (entity_type IN ('cities','districts','wards','streets','locations')),
  entity_id uuid NOT NULL, alias text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (entity_type, entity_id, alias));
CREATE TABLE address_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entity_type text NOT NULL, entity_id uuid NOT NULL,
  old_name text, new_name text, changed_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_address_history ON address_history(entity_type, entity_id, changed_at DESC);
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON address_history FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE FUNCTION build_location_search() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT normalize_text(concat_ws(' ', NEW.place_name, NEW.house_number, s.name, w.name, d.name, c.name,
    (SELECT string_agg(a.alias, ' ' ORDER BY a.alias) FROM address_aliases a
      WHERE (a.entity_type, a.entity_id) IN (('locations',NEW.id),('streets',s.id),('wards',w.id),('districts',d.id),('cities',c.id)))))
  INTO NEW.search_text
  FROM streets s JOIN wards w ON w.id=s.ward_id JOIN districts d ON d.id=w.district_id JOIN cities c ON c.id=d.city_id
  WHERE s.id = NEW.street_id;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER t_search BEFORE INSERT OR UPDATE ON locations FOR EACH ROW EXECUTE FUNCTION build_location_search();

-- A rename keeps the old name in history and as a searchable alias, then rebuilds dependent search text.
CREATE FUNCTION record_rename() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o text; n text;
BEGIN
  IF TG_TABLE_NAME = 'locations' THEN o := to_jsonb(OLD)->>'place_name'; n := to_jsonb(NEW)->>'place_name';
  ELSE o := to_jsonb(OLD)->>'name'; n := to_jsonb(NEW)->>'name'; END IF;
  IF o IS NOT DISTINCT FROM n THEN RETURN NULL; END IF;
  INSERT INTO address_history(entity_type, entity_id, old_name, new_name) VALUES (TG_TABLE_NAME, NEW.id, o, n);
  IF o IS NOT NULL THEN
    INSERT INTO address_aliases(entity_type, entity_id, alias) VALUES (TG_TABLE_NAME, NEW.id, o) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NULL;
END $$;
CREATE FUNCTION refresh_alias_search() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE locations l SET updated_at = now()
  FROM streets s JOIN wards w ON w.id=s.ward_id JOIN districts d ON d.id=w.district_id
  WHERE s.id=l.street_id AND NEW.entity_id IN (l.id, s.id, w.id, d.id, d.city_id);
  RETURN NULL;
END $$;
CREATE TRIGGER t_refresh AFTER INSERT ON address_aliases FOR EACH ROW EXECUTE FUNCTION refresh_alias_search();
CREATE TRIGGER t_rename AFTER UPDATE ON cities FOR EACH ROW EXECUTE FUNCTION record_rename();
CREATE TRIGGER t_rename AFTER UPDATE ON districts FOR EACH ROW EXECUTE FUNCTION record_rename();
CREATE TRIGGER t_rename AFTER UPDATE ON wards FOR EACH ROW EXECUTE FUNCTION record_rename();
CREATE TRIGGER t_rename AFTER UPDATE ON streets FOR EACH ROW EXECUTE FUNCTION record_rename();
CREATE TRIGGER t_rename AFTER UPDATE ON locations FOR EACH ROW EXECUTE FUNCTION record_rename();

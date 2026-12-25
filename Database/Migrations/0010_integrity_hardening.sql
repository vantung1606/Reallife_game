-- Closes gaps found in review: even with the API's database login, history and money rules cannot be sidestepped.

-- Trigger functions must never resolve table names to a caller's temporary tables.
ALTER FUNCTION check_ledger_balanced() SET search_path = realm, public, pg_temp;
ALTER FUNCTION check_parcel_owned()    SET search_path = realm, public, pg_temp;
ALTER FUNCTION check_stat_value()      SET search_path = realm, public, pg_temp;
ALTER FUNCTION log_stat_change()       SET search_path = realm, public, pg_temp;
DO $$ BEGIN EXECUTE format('REVOKE TEMPORARY ON DATABASE %I FROM PUBLIC', current_database()); END $$;

-- Stat history is written by the trigger only.
ALTER FUNCTION log_stat_change() SECURITY DEFINER;
REVOKE INSERT ON character_stat_changes FROM realm_app;

-- A ledger transaction accepts entries only inside the database transaction that created it.
ALTER TABLE ledger_transactions ADD COLUMN created_xid xid8;
CREATE FUNCTION stamp_ledger_transaction() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.created_xid := pg_current_xact_id(); RETURN NEW; END $$;
CREATE TRIGGER t_stamp BEFORE INSERT ON ledger_transactions FOR EACH ROW EXECUTE FUNCTION stamp_ledger_transaction();
CREATE FUNCTION check_ledger_open() RETURNS trigger LANGUAGE plpgsql SET search_path = realm, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM ledger_transactions WHERE id = NEW.transaction_id AND created_xid = pg_current_xact_id()) THEN
    RAISE EXCEPTION 'ledger transaction % is closed', NEW.transaction_id USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NULL;
END $$;
-- AFTER, so it also works when one statement creates the transaction and its entries.
CREATE TRIGGER t_open AFTER INSERT ON ledger_entries FOR EACH ROW EXECUTE FUNCTION check_ledger_open();

-- Sold or cancelled listings and revoked certificates stay that way.
CREATE FUNCTION protect_closed_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (TG_TABLE_NAME = 'property_listings' AND to_jsonb(OLD)->>'status' <> 'active')
     OR (TG_TABLE_NAME = 'property_certificates' AND to_jsonb(OLD)->>'revoked_at' IS NOT NULL) THEN
    RAISE EXCEPTION 'closed record in % is immutable', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER t_closed BEFORE UPDATE ON property_listings FOR EACH ROW EXECUTE FUNCTION protect_closed_record();
CREATE TRIGGER t_closed BEFORE UPDATE ON property_certificates FOR EACH ROW EXECUTE FUNCTION protect_closed_record();

-- Ownership always starts now and open; it cannot be backdated.
CREATE FUNCTION start_ownership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.acquired_at := now(); NEW.released_at := NULL; RETURN NEW; END $$;
CREATE TRIGGER t_start BEFORE INSERT ON parcel_ownership FOR EACH ROW EXECUTE FUNCTION start_ownership();

-- Land cannot change hands without a transfer record.
CREATE FUNCTION check_release_recorded() RETURNS trigger LANGUAGE plpgsql SET search_path = realm, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM property_transactions WHERE from_ownership_id = NEW.id) THEN
    RAISE EXCEPTION 'release of ownership % has no transfer record', NEW.id USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER t_recorded AFTER UPDATE ON parcel_ownership
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_release_recorded();

-- A sale must match its listing, and the buyer must have paid exactly that price.
CREATE FUNCTION check_sale_paid() RETURNS trigger LANGUAGE plpgsql SET search_path = realm, public, pg_temp AS $$
BEGIN
  IF NEW.type <> 'sale' THEN RETURN NULL; END IF;
  IF NOT EXISTS (SELECT 1 FROM property_listings
                 WHERE id = NEW.listing_id AND parcel_id = NEW.parcel_id AND ownership_id = NEW.from_ownership_id AND price = NEW.price) THEN
    RAISE EXCEPTION 'sale % does not match its listing', NEW.id USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM ledger_entries e JOIN wallets w ON w.ledger_account_id = e.account_id
                 JOIN parcel_ownership o ON o.id = NEW.to_ownership_id AND o.character_id = w.character_id
                 WHERE e.transaction_id = NEW.ledger_transaction_id AND e.amount = -NEW.price) THEN
    RAISE EXCEPTION 'sale % was not paid by the new owner', NEW.id USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER t_paid AFTER INSERT ON property_transactions
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_sale_paid();

-- Row triggers do not fire on TRUNCATE, so append-only tables need a statement trigger as well.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ledger_entries','ledger_transactions','bank_transactions','property_transactions','parcel_ownership','land_parcels',
    'address_history','character_stat_changes','election_votes','evidence_records','audit_logs','admin_actions'] LOOP
    EXECUTE format('CREATE TRIGGER t_no_truncate BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation()', t);
  END LOOP;
END $$;

-- Always rebuild search text after a rename, even when the old name was already an alias.
CREATE OR REPLACE FUNCTION record_rename() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE field text := CASE WHEN TG_TABLE_NAME = 'locations' THEN 'place_name' ELSE 'name' END;
        o text := to_jsonb(OLD)->>field; n text := to_jsonb(NEW)->>field;
BEGIN
  IF o IS NOT DISTINCT FROM n THEN RETURN NULL; END IF;
  INSERT INTO address_history(entity_type, entity_id, old_name, new_name) VALUES (TG_TABLE_NAME, NEW.id, o, n);
  IF o IS NOT NULL THEN
    INSERT INTO address_aliases(entity_type, entity_id, alias) VALUES (TG_TABLE_NAME, NEW.id, o) ON CONFLICT DO NOTHING;
  END IF;
  UPDATE locations l SET updated_at = now()
  FROM streets s JOIN wards w ON w.id = s.ward_id JOIN districts d ON d.id = w.district_id
  WHERE s.id = l.street_id AND NEW.id IN (l.id, s.id, w.id, d.id, d.city_id);
  RETURN NULL;
END $$;

-- The city can be smaller than its cadastre. Only open streets are built, simulated and sent to players;
-- the others keep their plots, owners and history, and are opened when the city needs the room.
ALTER TABLE streets ADD COLUMN is_open boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN streets.is_open IS 'Closed streets stay in the cadastre but are not part of the city that is played.';
CREATE INDEX ix_streets_open ON streets(ward_id) WHERE is_open;

-- Plots a newcomer could be given today.
CREATE FUNCTION free_starter_plots() RETURNS int LANGUAGE sql STABLE SET search_path = realm, public, pg_temp AS $$
  SELECT count(*)::int FROM starter_plots sp JOIN land_parcels p ON p.id = sp.parcel_id JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id
  WHERE s.is_open AND NOT sp.is_resident AND NOT EXISTS (SELECT 1 FROM starter_grants g WHERE g.parcel_id = sp.parcel_id) $$;

-- Opens the closed housing street nearest to the open ones when few plots are left. The server asks for this when it starts.
CREATE FUNCTION open_more_homes(wanted int) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = realm, public, pg_temp AS $$
DECLARE next uuid; opened int := 0;
BEGIN
  WHILE free_starter_plots() < wanted LOOP
    SELECT s.id INTO next FROM streets s
      WHERE NOT s.is_open AND EXISTS (SELECT 1 FROM streets o WHERE o.ward_id = s.ward_id AND o.is_open)
        AND EXISTS (SELECT 1 FROM locations l JOIN land_parcels p ON p.location_id = l.id JOIN starter_plots sp ON sp.parcel_id = p.id AND NOT sp.is_resident WHERE l.street_id = s.id)
      ORDER BY (SELECT min(abs((o.centerline[0])[1] - (s.centerline[0])[1])) FROM streets o WHERE o.ward_id = s.ward_id AND o.is_open), s.code LIMIT 1;
    EXIT WHEN next IS NULL;
    UPDATE streets SET is_open = true WHERE id = next; opened := opened + 1;
  END LOOP;
  RETURN opened;
END $$;
REVOKE ALL ON FUNCTION open_more_homes(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION open_more_homes(int), free_starter_plots() TO realm_app;

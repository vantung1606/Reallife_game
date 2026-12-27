-- The city becomes smaller: the western column stays, from the housing streets in the north to the beach in the south.
-- Nothing is deleted. Homes and land of players on closed streets change places with free plots on open ones: the parcel keeps its
-- number, owner, papers, house, furniture and garden, and only gets another address and other bounds.
DO $$
DECLARE
  swapped uuid[] := '{}'; players int; a record; b record; moved int := 0; land int := 0; best uuid[];
  facing_a int; facing_b int; front float8; middle float8; x0 float8; z0 float8; w float8; d float8; f record;
BEGIN
  SELECT count(*) INTO players FROM starter_grants;
  -- With this many households the western ward alone is too small, and the city stays as it is.
  IF players > 90 THEN RETURN; END IF;

  UPDATE streets s SET is_open = false FROM wards w WHERE w.id = s.ward_id AND NOT (w.code IN ('D01-W01','D03-W01','D06-W01') OR s.code IN ('S019','S020'));
  PERFORM open_more_homes(players + 30 - (SELECT count(*)::int FROM starter_grants g JOIN land_parcels p ON p.id = g.parcel_id JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id WHERE s.is_open));

  ALTER TABLE land_parcels DISABLE TRIGGER t_protect;
  ALTER TABLE land_parcels DROP CONSTRAINT ex_parcels_no_overlap;
  ALTER TABLE land_parcels DROP CONSTRAINT land_parcels_location_id_key;

  -- Homes stand together: as many plots as there are players, nearest to the café and the shop on the main street.
  SELECT coalesce(array_agg(id), '{}') INTO best FROM (
    SELECT p.id FROM starter_plots sp JOIN land_parcels p ON p.id = sp.parcel_id JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id
    WHERE s.is_open AND NOT sp.is_resident ORDER BY abs(l.position[0] - 200) + 1.5 * abs(l.position[1] + 115), p.parcel_code LIMIT players) q;
  FOR a IN SELECT p.id, p.location_id, p.bounds, p.area_m2, sp.setting, sp.terrain FROM starter_grants g JOIN land_parcels p ON p.id = g.parcel_id JOIN starter_plots sp ON sp.parcel_id = p.id
           WHERE p.id <> ALL (best) ORDER BY g.granted_at, p.parcel_code LOOP
    SELECT p.id, p.location_id, p.bounds, p.area_m2, sp.setting, sp.terrain INTO b FROM land_parcels p JOIN starter_plots sp ON sp.parcel_id = p.id JOIN locations l ON l.id = p.location_id
      WHERE p.id = ANY (best) AND NOT EXISTS (SELECT 1 FROM starter_grants g WHERE g.parcel_id = p.id) ORDER BY abs(l.position[0] - 200) + 1.5 * abs(l.position[1] + 115), p.parcel_code LIMIT 1;
    EXIT WHEN NOT FOUND;
    UPDATE land_parcels SET location_id = b.location_id, bounds = b.bounds, area_m2 = b.area_m2 WHERE id = a.id;
    UPDATE land_parcels SET location_id = a.location_id, bounds = a.bounds, area_m2 = a.area_m2 WHERE id = b.id;
    UPDATE starter_plots SET setting = b.setting, terrain = b.terrain WHERE parcel_id = a.id;
    UPDATE starter_plots SET setting = a.setting, terrain = a.terrain WHERE parcel_id = b.id;
    best := array_remove(best, b.id); moved := moved + 1;
  END LOOP;

  -- Land players bought, built on or run a business on, outside the open streets.
  FOR a IN SELECT p.id, p.location_id, p.bounds, p.area_m2, l.kind, (s.centerline[0])[1] AS street, dv.id AS building, dv.footprint
           FROM land_parcels p JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id
           LEFT JOIN LATERAL (SELECT id, footprint FROM developments WHERE parcel_id = p.id AND replaced_at IS NULL ORDER BY finished_at NULLS FIRST LIMIT 1) dv ON true
           WHERE NOT s.is_open AND NOT EXISTS (SELECT 1 FROM starter_plots sp WHERE sp.parcel_id = p.id) AND l.place_name IS NULL
             AND (EXISTS (SELECT 1 FROM parcel_ownership o WHERE o.parcel_id = p.id AND o.released_at IS NULL AND o.owner_type <> 'government') OR EXISTS (SELECT 1 FROM businesses c WHERE c.parcel_id = p.id AND c.status = 'active'))
           ORDER BY area(p.bounds) DESC, p.parcel_code LOOP
    facing_a := CASE WHEN a.street > (a.bounds[1])[1] THEN 1 ELSE -1 END; w := 0; d := 0; front := 0;
    IF a.building IS NOT NULL THEN
      SELECT max((x.footprint[0])[0] - (x.footprint[1])[0]), max(CASE WHEN facing_a > 0 THEN (a.bounds[0])[1] - (x.footprint[1])[1] ELSE (x.footprint[0])[1] - (a.bounds[1])[1] END) INTO w, d FROM developments x WHERE x.parcel_id = a.id AND x.replaced_at IS NULL;
    END IF;
    SELECT p.id, p.location_id, p.bounds, p.area_m2, l.kind, (s.centerline[0])[1] AS street INTO b FROM land_parcels p JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id
      WHERE s.is_open AND l.place_name IS NULL AND l.kind IN ('lot','plot') AND NOT EXISTS (SELECT 1 FROM starter_plots sp WHERE sp.parcel_id = p.id) AND NOT EXISTS (SELECT 1 FROM developments x WHERE x.parcel_id = p.id AND x.replaced_at IS NULL)
        AND NOT EXISTS (SELECT 1 FROM businesses c WHERE c.parcel_id = p.id AND c.status = 'active') AND EXISTS (SELECT 1 FROM parcel_ownership o WHERE o.parcel_id = p.id AND o.released_at IS NULL AND o.owner_type = 'government')
        AND (p.bounds[0])[0] - (p.bounds[1])[0] >= w + 4 AND (p.bounds[0])[1] - (p.bounds[1])[1] >= d + 2
      ORDER BY l.kind <> a.kind, abs(p.area_m2 - a.area_m2), p.parcel_code LIMIT 1;
    CONTINUE WHEN NOT FOUND;   -- stays where it is until its street is opened again
    facing_b := CASE WHEN b.street > (b.bounds[1])[1] THEN 1 ELSE -1 END;
    FOR f IN SELECT id, footprint FROM developments WHERE parcel_id = a.id AND replaced_at IS NULL LOOP
      w := (f.footprint[0])[0] - (f.footprint[1])[0]; d := (f.footprint[0])[1] - (f.footprint[1])[1]; middle := ((b.bounds[0])[0] + (b.bounds[1])[0]) / 2;
      front := CASE WHEN facing_a > 0 THEN (a.bounds[0])[1] - (f.footprint[0])[1] ELSE (f.footprint[1])[1] - (a.bounds[1])[1] END;
      x0 := round((middle - w / 2)::numeric, 1); z0 := CASE WHEN facing_b > 0 THEN (b.bounds[0])[1] - front - d ELSE (b.bounds[1])[1] + front END;
      UPDATE developments SET footprint = box(point(x0, z0), point(x0 + w, z0 + d)) WHERE id = f.id;
    END LOOP;
    UPDATE land_parcels SET location_id = b.location_id, bounds = b.bounds, area_m2 = b.area_m2 WHERE id = a.id;
    UPDATE land_parcels SET location_id = a.location_id, bounds = a.bounds, area_m2 = a.area_m2 WHERE id = b.id;
    -- What the land is comes along: an empty plot stays empty, a house stays a house.
    IF a.kind <> b.kind THEN UPDATE locations SET kind = a.kind WHERE id = b.location_id; UPDATE locations SET kind = b.kind WHERE id = a.location_id; END IF;
    land := land + 1; swapped := swapped || a.id || b.id;
  END LOOP;

  -- The cheap building land lay in quarters that are closed now. Some tall buildings nobody owns make room for it, at a fifth of the price.
  FOR a IN SELECT p.id, p.location_id FROM land_parcels p JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id JOIN wards w ON w.id = s.ward_id
           WHERE w.code = 'D03-W01' AND s.is_open AND l.kind = 'lot' AND l.place_name IS NULL AND NOT EXISTS (SELECT 1 FROM developments x WHERE x.parcel_id = p.id AND x.replaced_at IS NULL) AND NOT EXISTS (SELECT 1 FROM businesses c WHERE c.parcel_id = p.id AND c.status = 'active')
             AND EXISTS (SELECT 1 FROM parcel_ownership o JOIN property_listings pl ON pl.ownership_id = o.id AND pl.status = 'active' WHERE o.parcel_id = p.id AND o.released_at IS NULL AND o.owner_type = 'government') ORDER BY p.area_m2, p.parcel_code LIMIT 12 LOOP
    UPDATE locations SET kind = 'plot' WHERE id = a.location_id;
    UPDATE land_parcels SET reference_price = greatest(100, reference_price / 5) WHERE id = a.id; UPDATE property_listings SET price = greatest(100, price / 500 * 100) WHERE parcel_id = a.id AND status = 'active';
  END LOOP;

  ALTER TABLE land_parcels ADD CONSTRAINT land_parcels_location_id_key UNIQUE (location_id);
  ALTER TABLE land_parcels ADD CONSTRAINT ex_parcels_no_overlap EXCLUDE USING gist (bounds WITH &&);
  ALTER TABLE land_parcels ENABLE TRIGGER t_protect;
  -- Nobody can vote on, or build, what lies on a closed street, and a drawing for other bounds does not fit any more.
  UPDATE city_proposals c SET status = 'failed', outcome = 'Khu này tạm đóng.', decided_at = now()
    WHERE c.status = 'open' AND (c.parcel_id = ANY (swapped) OR EXISTS (SELECT 1 FROM land_parcels p JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id WHERE p.id = c.parcel_id AND NOT s.is_open)
      OR (c.ward_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM streets s WHERE s.ward_id = c.ward_id AND s.is_open)));
  INSERT INTO city_news(body) SELECT format('Thành phố thu gọn lại cho dễ đi. %s ngôi nhà và %s lô đất của cư dân đã được dời về gần nhau, đồ đạc và giấy tờ giữ nguyên.', moved, land) WHERE moved + land > 0;
END $$;

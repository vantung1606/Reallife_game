-- Seed 0030 asks for a plot of 44 x 58 m; in a city where players and residents hold those, the casino found none. Any plot of 38 x 40 m holds the whole hall: first shops and offices near the hotel, then empty plots elsewhere.
DO $$
DECLARE at record;
BEGIN
  IF EXISTS (SELECT 1 FROM locations l JOIN streets s ON s.id = l.street_id WHERE l.kind = 'casino' AND s.is_open) THEN RETURN; END IF;
  -- Never a plot somebody owns, rents, builds on or votes about, and never somebody's home.
  SELECT p.id AS parcel, l.id AS location INTO at FROM land_parcels p JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id
    WHERE s.is_open AND l.place_name IS NULL AND (l.kind = 'lot' AND p.zoning_code IN ('C1', 'O1') OR l.kind = 'plot') AND (p.bounds[0])[0] - (p.bounds[1])[0] >= 38 AND (p.bounds[0])[1] - (p.bounds[1])[1] >= 40
      AND EXISTS (SELECT 1 FROM parcel_ownership o WHERE o.parcel_id = p.id AND o.released_at IS NULL AND o.owner_type = 'government')
      AND NOT EXISTS (SELECT 1 FROM developments d WHERE d.parcel_id = p.id AND d.replaced_at IS NULL) AND NOT EXISTS (SELECT 1 FROM businesses b WHERE b.parcel_id = p.id AND b.status = 'active')
      AND NOT EXISTS (SELECT 1 FROM city_proposals c WHERE c.parcel_id = p.id AND c.status = 'open') AND NOT EXISTS (SELECT 1 FROM npc_profiles n WHERE n.home_location_id = l.id)
    ORDER BY l.kind = 'plot', abs((center(p.bounds))[0] - 408) + 2 * abs((center(p.bounds))[1] - 64), p.parcel_code LIMIT 1;
  IF NOT FOUND THEN RAISE NOTICE 'no plot is free for the casino'; RETURN; END IF;
  UPDATE locations SET kind = 'casino', place_name = 'Casino Ánh Trăng' WHERE id = at.location;
  UPDATE property_listings SET status = 'cancelled', closed_at = now() WHERE parcel_id = at.parcel AND status = 'active';
END $$;

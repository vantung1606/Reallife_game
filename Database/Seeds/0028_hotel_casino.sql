-- The first hotel and the casino of the city, on free plots of Đại lộ Nova. Their floors and rooms are those of InteriorSuites; players may build hotels of their own.
DO $$
DECLARE place record; at record;
BEGIN
  FOR place IN SELECT * FROM (VALUES ('hotel', 'Khách sạn Sao Mai', 42, 48, 361, 156), ('casino', 'Casino Ánh Trăng', 44, 58, 408, 64)) AS v(kind, name, w, d, x, z) LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM locations l JOIN streets s ON s.id = l.street_id WHERE l.kind = place.kind AND s.is_open);
    -- Never a plot somebody owns, rents, builds on or votes about, and never somebody's home.
    SELECT p.id AS parcel, l.id AS location INTO at FROM land_parcels p JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id
      WHERE s.is_open AND l.kind = 'lot' AND l.place_name IS NULL AND p.zoning_code IN ('C1', 'O1') AND (p.bounds[0])[0] - (p.bounds[1])[0] >= place.w AND (p.bounds[0])[1] - (p.bounds[1])[1] >= place.d
        AND EXISTS (SELECT 1 FROM parcel_ownership o WHERE o.parcel_id = p.id AND o.released_at IS NULL AND o.owner_type = 'government')
        AND NOT EXISTS (SELECT 1 FROM developments d WHERE d.parcel_id = p.id AND d.replaced_at IS NULL) AND NOT EXISTS (SELECT 1 FROM businesses b WHERE b.parcel_id = p.id AND b.status = 'active')
        AND NOT EXISTS (SELECT 1 FROM city_proposals c WHERE c.parcel_id = p.id AND c.status = 'open') AND NOT EXISTS (SELECT 1 FROM npc_profiles n WHERE n.home_location_id = l.id)
      ORDER BY abs((center(p.bounds))[0] - place.x) + 2 * abs((center(p.bounds))[1] - place.z), p.parcel_code LIMIT 1;
    IF FOUND THEN
      UPDATE locations SET kind = place.kind, place_name = place.name WHERE id = at.location;
      UPDATE property_listings SET status = 'cancelled', closed_at = now() WHERE parcel_id = at.parcel AND status = 'active';
    END IF;
  END LOOP;
END $$;

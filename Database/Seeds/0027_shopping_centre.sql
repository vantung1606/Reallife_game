-- The largest free plot of the city near the middle of Đại lộ Nova becomes a shopping centre. Its floors, its goods and its jobs are those every mall has (InteriorFloors, GoodsService).
DO $$
DECLARE at record;
BEGIN
  IF EXISTS (SELECT 1 FROM locations l JOIN streets s ON s.id = l.street_id WHERE l.kind = 'mall' AND s.is_open) THEN RETURN; END IF;
  -- Never a plot somebody owns, rents, builds on or votes about, and never somebody's home.
  SELECT p.id AS parcel, l.id AS location INTO at FROM land_parcels p JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id
    WHERE s.is_open AND l.kind = 'lot' AND l.place_name IS NULL AND (p.bounds[0])[0] - (p.bounds[1])[0] >= 40 AND (p.bounds[0])[1] - (p.bounds[1])[1] >= 46
      AND EXISTS (SELECT 1 FROM parcel_ownership o WHERE o.parcel_id = p.id AND o.released_at IS NULL AND o.owner_type = 'government')
      AND NOT EXISTS (SELECT 1 FROM developments d WHERE d.parcel_id = p.id AND d.replaced_at IS NULL) AND NOT EXISTS (SELECT 1 FROM businesses b WHERE b.parcel_id = p.id AND b.status = 'active')
      AND NOT EXISTS (SELECT 1 FROM city_proposals c WHERE c.parcel_id = p.id AND c.status = 'open') AND NOT EXISTS (SELECT 1 FROM npc_profiles n WHERE n.home_location_id = l.id)
    ORDER BY abs((center(p.bounds))[0] - 290) + 2 * abs((center(p.bounds))[1] - 130), p.parcel_code LIMIT 1;
  IF FOUND THEN
    UPDATE locations SET kind = 'mall', place_name = 'Nova Plaza' WHERE id = at.location;
    UPDATE property_listings SET status = 'cancelled', closed_at = now() WHERE parcel_id = at.parcel AND status = 'active';
  END IF;
END $$;

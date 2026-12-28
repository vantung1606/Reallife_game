-- The car park at the corner of Kỹ Sư becomes a repair garage; one plot the city still owns near the police station becomes the pet centre.
DO $$
DECLARE at record;
BEGIN
  UPDATE locations SET kind = 'garage', place_name = 'Gara Sáng Tạo' WHERE kind = 'parking' AND place_name = 'Bãi đỗ xe Sáng Tạo';
  -- Never a plot somebody owns, rents, builds on or votes about; the nearest to the first street of the city.
  SELECT p.id AS parcel, l.id AS location INTO at FROM land_parcels p JOIN locations l ON l.id = p.location_id JOIN streets s ON s.id = l.street_id
    WHERE s.is_open AND l.kind = 'lot' AND l.place_name IS NULL AND (p.bounds[0])[0] - (p.bounds[1])[0] >= 34
      AND EXISTS (SELECT 1 FROM parcel_ownership o WHERE o.parcel_id = p.id AND o.released_at IS NULL AND o.owner_type = 'government')
      AND NOT EXISTS (SELECT 1 FROM developments d WHERE d.parcel_id = p.id AND d.replaced_at IS NULL) AND NOT EXISTS (SELECT 1 FROM businesses b WHERE b.parcel_id = p.id AND b.status = 'active')
      AND NOT EXISTS (SELECT 1 FROM city_proposals c WHERE c.parcel_id = p.id AND c.status = 'open') AND NOT EXISTS (SELECT 1 FROM npc_profiles n WHERE n.home_location_id = l.id)
    ORDER BY abs((center(p.bounds))[0] - 120) + abs((center(p.bounds))[1] - 115), p.parcel_code LIMIT 1;
  IF FOUND THEN
    UPDATE locations SET kind = 'pet_center', place_name = 'Trung tâm Thú cưng Nova' WHERE id = at.location;
    UPDATE property_listings SET status = 'cancelled', closed_at = now() WHERE parcel_id = at.parcel AND status = 'active';
  END IF;
END $$;

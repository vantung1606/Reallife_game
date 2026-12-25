-- Every kind of zone has a place in the city: a street of offices, one side of the lantern street for leisure, services beside the school, and a street that may grow denser.
-- What already stands there stays; founded_as still says how the plot looked when the city was founded.
UPDATE land_parcels p SET zoning_code = v.zone
FROM locations l JOIN streets s ON s.id = l.street_id JOIN (VALUES
  ('Lê Minh Quang', 'C1', 'O1', 0), ('Phố Đèn Lồng', 'C1', 'E1', 2), ('Hoa Giấy', 'R1', 'S1', 2), ('Bằng Lăng', 'R1', 'RM', 0)
) v(street, old, zone, every) ON v.street = s.name::text
WHERE l.id = p.location_id AND l.kind = 'lot' AND l.place_name IS NULL AND p.zoning_code = v.old AND (v.every = 0 OR substring(l.house_number FROM '^[0-9]+')::int % v.every = 0)
  AND NOT EXISTS (SELECT 1 FROM parcel_ownership o WHERE o.parcel_id = p.id AND o.released_at IS NULL AND o.owner_type <> 'government');

-- The order in which residents move in: a server that runs with N residents takes the first N, so each one keeps name, face and memories at every size.
ALTER TABLE npc_profiles ADD COLUMN arrival integer UNIQUE CHECK (arrival >= 0);
COMMENT ON COLUMN npc_profiles.arrival IS 'Order of moving in; NULL for people who are not part of the walking population';
UPDATE npc_profiles n SET arrival = o.place FROM (
  SELECT n.id, row_number() OVER (ORDER BY n.home_location_id IS NOT NULL, n.name, n.id) - 1 AS place FROM npc_profiles n WHERE n.role = 'civilian' AND n.is_active) o WHERE o.id = n.id;

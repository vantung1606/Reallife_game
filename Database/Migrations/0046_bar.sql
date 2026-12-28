-- A kind of place of its own for the bar, and things sold only there.
ALTER TABLE locations DROP CONSTRAINT locations_kind_check, ADD CONSTRAINT locations_kind_check CHECK (kind IN ('lot','home','apartment','mall','shop','restaurant','cafe','office','hospital','police','military','school','industrial','farm','parking','bus_station','park','fire_station','court','city_hall','land_registry','bank','post_office','utility','plot','yard','garage','pet_center','bar'));
ALTER TABLE goods ADD COLUMN in_bar boolean NOT NULL DEFAULT false;

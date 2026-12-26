-- Wards look different: the city, a village, rice fields, new building land and a place for industry. Locations can be empty building land or an open storage yard.
ALTER TABLE wards ADD COLUMN look text NOT NULL DEFAULT 'city' CHECK (look IN ('city','village','fields','new','works'));
ALTER TABLE locations DROP CONSTRAINT locations_kind_check;
ALTER TABLE locations ADD CONSTRAINT locations_kind_check CHECK (kind IN
  ('lot','home','apartment','mall','shop','restaurant','cafe','office','hospital','police','military','school',
   'industrial','farm','parking','bus_station','park','fire_station','court','city_hall','land_registry','bank','post_office','utility','plot','yard'));

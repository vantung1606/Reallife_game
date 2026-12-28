-- Stickers and small things on the roof of an owned racing car; 0 is none.
ALTER TABLE racing_cars ADD COLUMN decal smallint NOT NULL DEFAULT 0 CHECK (decal BETWEEN 0 AND 5), ADD COLUMN charm smallint NOT NULL DEFAULT 0 CHECK (charm BETWEEN 0 AND 5);
GRANT UPDATE (decal, charm) ON racing_cars TO realm_app;

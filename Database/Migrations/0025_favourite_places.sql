-- Places a character wants to find again quickly. The limit is kept by the server's own insert.
CREATE TABLE favourite_places (
  character_id uuid NOT NULL REFERENCES characters(id), parcel_id uuid NOT NULL REFERENCES land_parcels(id), saved_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (character_id, parcel_id));
CREATE INDEX ix_favourites_parcel ON favourite_places(parcel_id);
GRANT SELECT, INSERT, DELETE ON favourite_places TO realm_app;

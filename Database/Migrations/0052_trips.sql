-- Rides given to people of the city, parcels carried for neighbours, and what a club reaches together in a week.
CREATE TABLE trips (
  id uuid PRIMARY KEY, character_id uuid NOT NULL REFERENCES characters(id), kind text NOT NULL CHECK (kind IN ('ride','parcel')),
  metres integer NOT NULL CHECK (metres > 0), fare bigint NOT NULL CHECK (fare > 0), done_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_trips_character ON trips(character_id, done_at);
CREATE TABLE club_goals (
  organization_id uuid NOT NULL REFERENCES organizations(id), week date NOT NULL, points integer NOT NULL, amount bigint NOT NULL, paid_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, week));
GRANT SELECT, INSERT ON trips, club_goals TO realm_app;

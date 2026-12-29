-- A visitor may leave one heart a week in somebody's home; and vehicles can be painted again.
CREATE TABLE home_hearts (owner_id uuid NOT NULL REFERENCES characters(id), by_id uuid NOT NULL REFERENCES characters(id), week date NOT NULL, given_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (owner_id, by_id, week), CHECK (owner_id <> by_id));
CREATE INDEX ix_home_hearts_by ON home_hearts(by_id, given_at);
GRANT SELECT, INSERT ON home_hearts TO realm_app;
GRANT UPDATE (color) ON vehicles TO realm_app;

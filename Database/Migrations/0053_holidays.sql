-- One present a day while a feast of the calendar lasts.
CREATE TABLE holiday_gifts (character_id uuid NOT NULL REFERENCES characters(id), day date NOT NULL, code text NOT NULL, amount bigint NOT NULL CHECK (amount > 0), taken_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (character_id, day));
GRANT SELECT, INSERT ON holiday_gifts TO realm_app;

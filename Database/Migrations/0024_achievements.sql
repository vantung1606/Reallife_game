-- What characters have achieved, the title they chose to carry, and the city events they were at.
CREATE TABLE character_achievements (
  character_id uuid NOT NULL REFERENCES characters(id), code text NOT NULL CHECK (code ~ '^[a-z0-9_]{2,40}$'),
  earned_at timestamptz NOT NULL DEFAULT now(), gift_id uuid REFERENCES character_furniture(id) ON DELETE SET NULL, PRIMARY KEY (character_id, code));
CREATE INDEX ix_achievements_gift ON character_achievements(gift_id) WHERE gift_id IS NOT NULL;
COMMENT ON COLUMN character_achievements.gift_id IS 'Furniture given for it, which does not count as bought.';
-- The title comes from an achievement of the character; the key makes sure of that.
ALTER TABLE characters ADD COLUMN title_code text, ADD CONSTRAINT fk_characters_title FOREIGN KEY (id, title_code) REFERENCES character_achievements(character_id, code);
CREATE INDEX ix_characters_title ON characters(id, title_code) WHERE title_code IS NOT NULL;

CREATE TABLE event_visits (
  character_id uuid NOT NULL REFERENCES characters(id), day integer NOT NULL CHECK (day >= 0), kind text NOT NULL, visited_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (character_id, day, kind));

GRANT SELECT, INSERT ON character_achievements, event_visits TO realm_app;
GRANT UPDATE (title_code) ON characters TO realm_app;

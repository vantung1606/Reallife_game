-- People are small and round from now on: a new table of parameters and a new wardrobe come with seed 0018.
-- What somebody looked like before is kept, so nothing that a player has made is lost.
CREATE TABLE earlier_looks (
  character_id uuid PRIMARY KEY REFERENCES characters(id),
  appearance jsonb NOT NULL, outfits jsonb NOT NULL, kept_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO earlier_looks(character_id, appearance, outfits)
SELECT a.character_id, a.parameters, coalesce((SELECT jsonb_agg(jsonb_build_object('name', o.name, 'worn', o.is_equipped, 'items', (SELECT coalesce(jsonb_agg(i.item_code ORDER BY i.item_code), '[]') FROM character_outfit_items i WHERE i.outfit_id = o.id)) ORDER BY o.name) FROM character_outfits o WHERE o.character_id = a.character_id), '[]')
FROM character_appearances a;

-- Three ways to a piece of clothing: owned from the first day, for sale, or neither (worn at work and given as a reward).
ALTER TABLE clothing_items ADD COLUMN for_sale boolean NOT NULL DEFAULT false, ADD CONSTRAINT ck_free_or_for_sale CHECK (NOT (is_starter AND for_sale));

-- Six places in every account for looks made in the dressing room.
CREATE TABLE saved_looks (
  user_id uuid NOT NULL REFERENCES users(id),
  place smallint NOT NULL CHECK (place BETWEEN 1 AND 6),
  gender text NOT NULL CHECK (gender IN ('female','male','unspecified')),
  parameters jsonb NOT NULL CHECK (jsonb_typeof(parameters) = 'object'),
  items text[] NOT NULL CHECK (cardinality(items) <= 10),
  saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, place)
);
GRANT SELECT, INSERT, DELETE ON saved_looks TO realm_app;
GRANT UPDATE (gender, parameters, items, saved_at) ON saved_looks TO realm_app;
GRANT SELECT ON earlier_looks TO realm_app;
-- The dressing room changes the whole person at once.
GRANT UPDATE (display_gender) ON characters TO realm_app;

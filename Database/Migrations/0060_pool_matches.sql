-- Finished 8-ball pool matches at the Billiards Club for feats, weekly quests, and PvP rankings.
CREATE TABLE pool_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_id smallint NOT NULL CHECK (table_id BETWEEN 1 AND 13),
  floor smallint NOT NULL CHECK (floor BETWEEN 0 AND 3),
  character_a uuid REFERENCES characters(id) ON DELETE SET NULL,
  character_b uuid REFERENCES characters(id) ON DELETE SET NULL,
  name_a text NOT NULL,
  name_b text NOT NULL,
  winner smallint NOT NULL CHECK (winner IN (0, 1)),
  given_up boolean NOT NULL DEFAULT false,
  shots smallint NOT NULL DEFAULT 0 CHECK (shots >= 0),
  ended_at timestamptz NOT NULL DEFAULT now(),
  CHECK (character_a IS NOT NULL OR character_b IS NOT NULL)
);
CREATE INDEX ix_pool_matches_a ON pool_matches(character_a, ended_at DESC) WHERE character_a IS NOT NULL;
CREATE INDEX ix_pool_matches_b ON pool_matches(character_b, ended_at DESC) WHERE character_b IS NOT NULL;

GRANT SELECT, INSERT ON pool_matches TO realm_app;

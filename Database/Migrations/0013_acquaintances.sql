-- Residents remember the people they have talked to.
CREATE TABLE npc_acquaintances (
  character_id uuid NOT NULL REFERENCES characters(id), npc_id uuid NOT NULL REFERENCES npc_profiles(id),
  meetings integer NOT NULL DEFAULT 1 CHECK (meetings > 0), last_met_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (character_id, npc_id));
CREATE INDEX ix_npc_acquaintances_npc ON npc_acquaintances(npc_id);
GRANT SELECT, INSERT, UPDATE (meetings, last_met_at) ON npc_acquaintances TO realm_app;

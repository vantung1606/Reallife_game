-- Persistent player notifications so offline rewards, market sales, friend requests, and club news survive logout.
CREATE TABLE notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  text text NOT NULL CHECK (length(text) BETWEEN 1 AND 300),
  app text CHECK (app IS NULL OR app IN ('friends','messages','feats','bank','events','quests','city','market','business')),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_notifications_character ON notifications(character_id, id DESC);
CREATE INDEX ix_notifications_unread ON notifications(character_id) WHERE read_at IS NULL;

GRANT SELECT ON notifications TO realm_app;
GRANT INSERT (character_id, text, app) ON notifications TO realm_app;
GRANT UPDATE (read_at) ON notifications TO realm_app;

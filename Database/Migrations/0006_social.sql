CREATE TABLE friendships (
  character_a uuid NOT NULL REFERENCES characters(id), character_b uuid NOT NULL REFERENCES characters(id),
  requested_by uuid NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','blocked')),
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (character_a, character_b),
  CHECK (character_a < character_b), CHECK (requested_by IN (character_a, character_b)));
CREATE INDEX ix_friendships_b ON friendships(character_b);
CREATE TABLE relationships (
  from_character_id uuid NOT NULL REFERENCES characters(id), to_character_id uuid NOT NULL REFERENCES characters(id),
  affinity smallint NOT NULL DEFAULT 0 CHECK (affinity BETWEEN -100 AND 100),
  trust smallint NOT NULL DEFAULT 0 CHECK (trust BETWEEN -100 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (from_character_id, to_character_id), CHECK (from_character_id <> to_character_id));
CREATE INDEX ix_relationships_to ON relationships(to_character_id);
CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name citext NOT NULL UNIQUE, purpose text NOT NULL,
  founder_character_id uuid NOT NULL REFERENCES characters(id), created_at timestamptz NOT NULL DEFAULT now(), dissolved_at timestamptz);
CREATE INDEX ix_organizations_founder ON organizations(founder_character_id);
CREATE TABLE organization_members (
  organization_id uuid NOT NULL REFERENCES organizations(id), character_id uuid NOT NULL REFERENCES characters(id),
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('leader','officer','member')), joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, character_id));
CREATE INDEX ix_org_members_character ON organization_members(character_id);
CREATE TABLE chat_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, channel text NOT NULL,
  sender_character_id uuid NOT NULL REFERENCES characters(id), body text NOT NULL CHECK (length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(), moderated_at timestamptz);
CREATE INDEX ix_chat_channel ON chat_messages(channel, id DESC);
CREATE INDEX ix_chat_sender ON chat_messages(sender_character_id, id DESC);
CREATE TABLE player_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reporter_user_id uuid NOT NULL REFERENCES users(id),
  reported_user_id uuid NOT NULL REFERENCES users(id), reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','actioned','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(), CHECK (reporter_user_id <> reported_user_id));
CREATE INDEX ix_reports_reported ON player_reports(reported_user_id);
CREATE INDEX ix_reports_reporter ON player_reports(reporter_user_id);
CREATE TABLE social_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), host_character_id uuid NOT NULL REFERENCES characters(id),
  location_id uuid NOT NULL REFERENCES locations(id), title text NOT NULL,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, CHECK (ends_at > starts_at));
CREATE INDEX ix_social_events_time ON social_events(starts_at);
CREATE INDEX ix_social_events_host ON social_events(host_character_id);
CREATE INDEX ix_social_events_location ON social_events(location_id);

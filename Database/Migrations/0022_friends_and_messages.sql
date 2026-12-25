-- Friends, private messages and reports. Private messages live in chat_messages, channel 'dm:<smaller id>:<larger id>'.
CREATE TABLE message_reads (
  character_id uuid NOT NULL REFERENCES characters(id), other_id uuid NOT NULL REFERENCES characters(id),
  last_read bigint NOT NULL, PRIMARY KEY (character_id, other_id), CHECK (character_id <> other_id));
CREATE INDEX ix_message_reads_other ON message_reads(other_id);
ALTER TABLE player_reports ADD COLUMN category text NOT NULL DEFAULT 'other' CHECK (category IN ('insult','spam','cheating','name','other')),
  ADD CONSTRAINT ck_report_length CHECK (length(reason) <= 500);
-- One open report about the same person at a time.
CREATE UNIQUE INDEX ux_reports_open ON player_reports(reporter_user_id, reported_user_id) WHERE status = 'open';
-- Whole names are found whatever the case of their letters. The database may run in the C locale, where citext folds only a to z.
CREATE INDEX ix_characters_folded_name ON characters (lower(name::text COLLATE "und-x-icu")) WHERE deleted_at IS NULL;
GRANT INSERT, UPDATE (status, requested_by), DELETE ON friendships TO realm_app;
GRANT INSERT, UPDATE (status) ON player_reports TO realm_app;
GRANT SELECT, INSERT, UPDATE (last_read) ON message_reads TO realm_app;

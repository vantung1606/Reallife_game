CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_user_id uuid REFERENCES users(id),
  action text NOT NULL, entity_type text, entity_id text, ip inet, data jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_audit_actor ON audit_logs(actor_user_id, id DESC);
CREATE INDEX ix_audit_entity ON audit_logs(entity_type, entity_id, id DESC);
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TABLE admin_actions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, admin_user_id uuid NOT NULL REFERENCES users(id), action text NOT NULL,
  target_type text NOT NULL, target_id text NOT NULL, reason text NOT NULL CHECK (length(reason) >= 10), created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_admin_actions_admin ON admin_actions(admin_user_id, id DESC);
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON admin_actions FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TABLE system_configs (key text PRIMARY KEY, value jsonb NOT NULL, description text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());

-- Least privilege: read everything, then write only what the implemented API needs.
-- A later module's migration grants its own tables; nothing is granted in advance.
GRANT USAGE ON SCHEMA realm TO realm_app;
GRANT SELECT ON ALL TABLES IN SCHEMA realm TO realm_app;
GRANT USAGE ON SEQUENCE certificate_number_seq TO realm_app;
GRANT INSERT ON users, account_security, user_sessions, refresh_tokens, password_reset_tokens, player_profiles, characters,
  character_appearances, character_clothing, character_outfits, character_outfit_items, character_stats, character_stat_changes,
  ledger_transactions, ledger_entries, wallets, parcel_ownership, property_certificates, property_listings, property_transactions, audit_logs TO realm_app;
GRANT INSERT (kind, character_id, business_id) ON ledger_accounts TO realm_app;
GRANT UPDATE (password_hash, updated_at) ON users TO realm_app;
GRANT UPDATE ON account_security TO realm_app;
GRANT UPDATE (revoked_at, revoke_reason) ON user_sessions TO realm_app;
GRANT UPDATE (used_at) ON refresh_tokens, password_reset_tokens TO realm_app;
GRANT UPDATE (display_name, bio, locale, updated_at) ON player_profiles TO realm_app;
GRANT UPDATE (public_ownership, updated_at, deleted_at) ON characters TO realm_app;
GRANT UPDATE (parameters, schema_version, updated_at) ON character_appearances TO realm_app;
GRANT UPDATE (value, updated_at) ON character_stats TO realm_app;
GRANT UPDATE (name, is_equipped) ON character_outfits TO realm_app;
GRANT DELETE ON character_outfits, character_outfit_items TO realm_app;
GRANT UPDATE (released_at) ON parcel_ownership TO realm_app;
GRANT UPDATE (revoked_at) ON property_certificates TO realm_app;
GRANT UPDATE (status, closed_at) ON property_listings TO realm_app;

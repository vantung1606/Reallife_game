CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username citext NOT NULL UNIQUE CHECK (username ~ '^[A-Za-z0-9_]{3,24}$'),
  email citext NOT NULL UNIQUE CHECK (length(email) BETWEEN 5 AND 254),
  password_hash text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','banned','deleted')),
  is_test_account boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK ((status = 'deleted') = (deleted_at IS NOT NULL))
);
CREATE TABLE account_security (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  failed_login_count int NOT NULL DEFAULT 0 CHECK (failed_login_count >= 0),
  locked_until timestamptz,
  last_login_at timestamptz,
  password_changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE roles (code text PRIMARY KEY, description text NOT NULL);
CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users(id),
  role_code text NOT NULL REFERENCES roles(code),
  granted_by uuid REFERENCES users(id),
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_code)
);
CREATE INDEX ix_user_roles_role ON user_roles(role_code);
CREATE TABLE user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  ip inet, user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
  revoked_at timestamptz, revoke_reason text,
  CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL))
);
CREATE INDEX ix_sessions_user_active ON user_sessions(user_id) WHERE revoked_at IS NULL;
-- Refresh tokens rotate; presenting a used one revokes the whole session.
CREATE TABLE refresh_tokens (
  token_hash bytea PRIMARY KEY CHECK (length(token_hash) = 32),
  session_id uuid NOT NULL REFERENCES user_sessions(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz
);
CREATE INDEX ix_refresh_session ON refresh_tokens(session_id);
CREATE TABLE password_reset_tokens (
  token_hash bytea PRIMARY KEY CHECK (length(token_hash) = 32),
  user_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX ix_reset_user ON password_reset_tokens(user_id);
CREATE TABLE player_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 40),
  bio text NOT NULL DEFAULT '' CHECK (length(bio) <= 500),
  locale text NOT NULL DEFAULT 'vi-VN',
  max_characters smallint NOT NULL DEFAULT 3 CHECK (max_characters BETWEEN 1 AND 10),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE characters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  name citext NOT NULL CHECK (length(name) BETWEEN 2 AND 40),
  age smallint NOT NULL CHECK (age BETWEEN 18 AND 100),
  display_gender text NOT NULL CHECK (display_gender IN ('female','male','unspecified')),
  public_ownership boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX ux_characters_name ON characters(name) WHERE deleted_at IS NULL;
CREATE INDEX ix_characters_user ON characters(user_id) WHERE deleted_at IS NULL;

-- Data-driven Character Creator limits; the API rejects keys or values outside these rows.
CREATE TABLE appearance_parameters (
  key text PRIMARY KEY CHECK (key ~ '^[a-z]+(\.[a-z_]+)+$'),
  category text NOT NULL CHECK (category IN ('face','skin','hair','body')),
  unit text NOT NULL,
  min_value numeric(8,3) NOT NULL, max_value numeric(8,3) NOT NULL, default_value numeric(8,3) NOT NULL,
  step numeric(8,3) NOT NULL CHECK (step > 0),
  CHECK (min_value < max_value AND default_value BETWEEN min_value AND max_value)
);
CREATE TABLE character_appearances (
  character_id uuid PRIMARY KEY REFERENCES characters(id),
  schema_version int NOT NULL DEFAULT 1,
  parameters jsonb NOT NULL CHECK (jsonb_typeof(parameters) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE clothing_items (
  code text PRIMARY KEY,
  slot text NOT NULL CHECK (slot IN ('top','bottom','dress','footwear','hat','glasses','watch','jewelry','backpack','accessory')),
  name text NOT NULL,
  reference_price bigint NOT NULL CHECK (reference_price >= 0),
  is_starter boolean NOT NULL DEFAULT false,
  asset_status text NOT NULL DEFAULT 'missing' CHECK (asset_status IN ('missing','placeholder','final'))
);
CREATE TABLE character_clothing (
  character_id uuid NOT NULL REFERENCES characters(id),
  item_code text NOT NULL REFERENCES clothing_items(code),
  acquired_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (character_id, item_code)
);
CREATE INDEX ix_character_clothing_item ON character_clothing(item_code);
CREATE TABLE character_outfits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id uuid NOT NULL REFERENCES characters(id),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  is_equipped boolean NOT NULL DEFAULT false,
  UNIQUE (character_id, name), UNIQUE (id, character_id)
);
CREATE UNIQUE INDEX ux_outfit_equipped ON character_outfits(character_id) WHERE is_equipped;
CREATE TABLE character_outfit_items (
  outfit_id uuid NOT NULL,
  character_id uuid NOT NULL,
  item_code text NOT NULL,
  PRIMARY KEY (outfit_id, item_code),
  FOREIGN KEY (outfit_id, character_id) REFERENCES character_outfits(id, character_id) ON DELETE CASCADE,
  FOREIGN KEY (character_id, item_code) REFERENCES character_clothing(character_id, item_code)
);
CREATE INDEX ix_outfit_items_owned ON character_outfit_items(character_id, item_code);

-- "derived" stats (assets, debt, fines) are computed from their source tables, never stored twice.
CREATE TABLE stat_definitions (
  key text PRIMARY KEY,
  category text NOT NULL CHECK (category IN ('fitness','skill','social','career','finance','legal')),
  name_vi text NOT NULL,
  storage text NOT NULL CHECK (storage IN ('stored','derived')),
  unit text NOT NULL,
  min_value numeric(20,3) NOT NULL, max_value numeric(20,3), default_value numeric(20,3) NOT NULL,
  increases_by text NOT NULL, decreases_by text NOT NULL, gameplay_effect text NOT NULL,
  CHECK (default_value >= min_value AND (max_value IS NULL OR default_value <= max_value)),
  CHECK (storage = 'derived' OR max_value IS NOT NULL)
);
CREATE TABLE character_stats (
  character_id uuid NOT NULL REFERENCES characters(id),
  stat_key text NOT NULL REFERENCES stat_definitions(key),
  value numeric(20,3) NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (character_id, stat_key)
);
CREATE INDEX ix_character_stats_key ON character_stats(stat_key);
CREATE TABLE character_stat_changes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  character_id uuid NOT NULL, stat_key text NOT NULL,
  old_value numeric(20,3), new_value numeric(20,3) NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (character_id, stat_key) REFERENCES character_stats(character_id, stat_key)
);
CREATE INDEX ix_stat_changes ON character_stat_changes(character_id, stat_key, changed_at DESC);
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON character_stat_changes FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE FUNCTION check_stat_value() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d stat_definitions;
BEGIN
  SELECT * INTO d FROM stat_definitions WHERE key = NEW.stat_key;
  IF d.storage = 'derived' THEN
    RAISE EXCEPTION 'stat % is derived and cannot be stored', NEW.stat_key USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.value < d.min_value OR NEW.value > d.max_value THEN
    RAISE EXCEPTION 'stat % value % outside [%, %]', NEW.stat_key, NEW.value, d.min_value, d.max_value USING ERRCODE = 'check_violation';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER t_check BEFORE INSERT OR UPDATE ON character_stats FOR EACH ROW EXECUTE FUNCTION check_stat_value();
CREATE FUNCTION log_stat_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.value <> OLD.value THEN
    INSERT INTO character_stat_changes(character_id, stat_key, old_value, new_value)
    VALUES (NEW.character_id, NEW.stat_key, CASE WHEN TG_OP='UPDATE' THEN OLD.value END, NEW.value);
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER t_log AFTER INSERT OR UPDATE ON character_stats FOR EACH ROW EXECUTE FUNCTION log_stat_change();

CREATE TRIGGER t_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER t_updated BEFORE UPDATE ON player_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER t_updated BEFORE UPDATE ON characters FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER t_updated BEFORE UPDATE ON character_appearances FOR EACH ROW EXECUTE FUNCTION set_updated_at();

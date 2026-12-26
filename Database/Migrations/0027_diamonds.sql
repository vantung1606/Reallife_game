-- Diamonds belong to the account. They come from the quests of a week or from a bank transfer, and can be spent but never bought with the money of the game.
CREATE TABLE gem_wallets (
  user_id uuid PRIMARY KEY REFERENCES users(id), balance integer NOT NULL DEFAULT 0, CONSTRAINT ck_enough_gems CHECK (balance >= 0));
CREATE TABLE gem_entries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES gem_wallets(user_id), character_id uuid REFERENCES characters(id),
  amount integer NOT NULL CHECK (amount <> 0), kind text NOT NULL CHECK (kind IN ('weekly','top_up','exchange','outfit')), key text NOT NULL CHECK (length(key) BETWEEN 4 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (user_id, kind, key), CHECK ((amount > 0) = (kind IN ('weekly','top_up'))));
CREATE INDEX ix_gem_entries_character ON gem_entries(character_id);
COMMENT ON COLUMN gem_entries.key IS 'Makes every movement happen once: the week and quest, the order, or the key of the request.';
-- Balances change only here; the trigger runs after the insert, so an entry that was there already changes nothing.
CREATE FUNCTION apply_gem_entry() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = realm, pg_temp AS $$
BEGIN UPDATE gem_wallets SET balance = balance + NEW.amount WHERE user_id = NEW.user_id; RETURN NULL; END $$;
CREATE TRIGGER t_apply AFTER INSERT ON gem_entries FOR EACH ROW EXECUTE FUNCTION apply_gem_entry();
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON gem_entries FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- An order is paid by a bank transfer that carries its code.
CREATE TABLE gem_orders (
  code text PRIMARY KEY CHECK (code ~ '^RLM[A-Z2-9]{8}$'), user_id uuid NOT NULL REFERENCES users(id), pack text NOT NULL, gems integer NOT NULL CHECK (gems > 0), price_vnd integer NOT NULL CHECK (price_vnd > 0),
  created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz);
CREATE INDEX ix_gem_orders_user ON gem_orders(user_id, created_at DESC);
-- Everything the bank reported, also transfers that fit no order, so that the owner can settle them.
CREATE TABLE gem_payments (
  provider_id bigint PRIMARY KEY, order_code text REFERENCES gem_orders(code), amount_vnd bigint NOT NULL, content text NOT NULL, reference text NOT NULL DEFAULT '',
  outcome text NOT NULL CHECK (outcome IN ('paid','too_little','already_paid','no_order')), received_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_gem_payments_order ON gem_payments(order_code) WHERE order_code IS NOT NULL;
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON gem_payments FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

GRANT SELECT ON gem_wallets, gem_entries, gem_orders, gem_payments TO realm_app;
GRANT INSERT (user_id) ON gem_wallets TO realm_app;
GRANT INSERT ON gem_entries, gem_orders, gem_payments TO realm_app;
GRANT UPDATE (paid_at) ON gem_orders TO realm_app;

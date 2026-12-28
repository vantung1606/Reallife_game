-- VIP fashion: pieces that are sold for diamonds only, the collections they belong to, and names for looks that were kept.
ALTER TABLE clothing_items ADD COLUMN vip boolean NOT NULL DEFAULT false, ADD COLUMN sold_until date,
  ADD CONSTRAINT ck_vip_is_bought CHECK (NOT vip OR (NOT is_starter AND NOT for_sale));
COMMENT ON COLUMN clothing_items.sold_until IS 'The last day it is sold, counted in Viet Nam. Who owns it keeps it.';
CREATE TABLE fashion_collections (
  code text PRIMARY KEY, name text NOT NULL, about text NOT NULL, rarity text NOT NULL CHECK (rarity IN ('rare','epic','legendary','limited')), style text NOT NULL,
  worn_by text NOT NULL CHECK (worn_by IN ('all','girl','boy')), sold_until date, sort_order smallint NOT NULL UNIQUE, CHECK ((rarity = 'limited') = (sold_until IS NOT NULL)));
CREATE TABLE fashion_collection_items (
  collection_code text NOT NULL REFERENCES fashion_collections(code), item_code text NOT NULL REFERENCES clothing_items(code), sort_order smallint NOT NULL, PRIMARY KEY (collection_code, item_code));
CREATE INDEX ix_collection_items_item ON fashion_collection_items(item_code);
-- What was bought with diamonds, so that a player can look it up. The money itself stands in gem_entries.
CREATE TABLE fashion_purchases (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id), character_id uuid NOT NULL REFERENCES characters(id), collection_code text REFERENCES fashion_collections(code),
  items text[] NOT NULL CHECK (cardinality(items) > 0), gems integer NOT NULL CHECK (gems > 0), bought_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_fashion_purchases_user ON fashion_purchases(user_id, id DESC);
ALTER TABLE saved_looks ADD COLUMN name text CHECK (length(name) BETWEEN 1 AND 24);
GRANT SELECT ON fashion_collections, fashion_collection_items TO realm_app;
GRANT SELECT, INSERT ON fashion_purchases TO realm_app;
GRANT UPDATE (name) ON saved_looks TO realm_app;

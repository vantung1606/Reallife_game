-- Cars that players buy, drive and park. How a model drives is defined in code (CarModel); here are its texts and price.
CREATE TABLE vehicle_models (
  code text PRIMARY KEY, name text NOT NULL, description text NOT NULL,
  price bigint NOT NULL CHECK (price > 0), sort_order smallint NOT NULL UNIQUE);

CREATE TABLE vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number integer GENERATED ALWAYS AS IDENTITY (START WITH 1000) UNIQUE,   -- also the number in the simulation; city traffic uses the ones below 1000
  character_id uuid NOT NULL REFERENCES characters(id),
  model_code text NOT NULL REFERENCES vehicle_models(code),
  color smallint NOT NULL CHECK (color BETWEEN 0 AND 7),
  x double precision NOT NULL, z double precision NOT NULL, yaw double precision NOT NULL,
  is_locked boolean NOT NULL DEFAULT true,
  acquired_at timestamptz NOT NULL DEFAULT now(), sold_at timestamptz);
-- One car per person for now; there is one parking place beside each house.
CREATE UNIQUE INDEX ux_vehicles_owner ON vehicles(character_id) WHERE sold_at IS NULL;
CREATE INDEX ix_vehicles_character ON vehicles(character_id);
CREATE INDEX ix_vehicles_model ON vehicles(model_code);

ALTER TABLE ledger_transactions DROP CONSTRAINT ledger_transactions_kind_check;
ALTER TABLE ledger_transactions ADD CONSTRAINT ledger_transactions_kind_check CHECK (kind IN
  ('starting_grant','transfer','property_sale','salary','tax','fine','fine_refund','loan','loan_payment','interest','deposit','withdrawal','rent','purchase','reward','vehicle_sale'));

GRANT SELECT ON vehicle_models, vehicles TO realm_app;
GRANT INSERT (character_id, model_code, color, x, z, yaw) ON vehicles TO realm_app;
GRANT UPDATE (x, z, yaw, is_locked, sold_at) ON vehicles TO realm_app;

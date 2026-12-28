-- Petrol in the tank of a car, in percent. Every car starts, and has started, with a full one.
ALTER TABLE vehicles ADD COLUMN fuel double precision NOT NULL DEFAULT 100 CHECK (fuel BETWEEN 0 AND 100);
GRANT UPDATE (fuel) ON vehicles TO realm_app;

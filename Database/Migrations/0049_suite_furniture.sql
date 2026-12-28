-- Furniture of a flat once its owner has arranged it: a list of {kind, x, z, turn, paid}. NULL: as it was handed over. layout grows with every change, so that two windows cannot overwrite each other.
ALTER TABLE suites ADD COLUMN items jsonb CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) <= 80), ADD COLUMN layout integer NOT NULL DEFAULT 0;
GRANT UPDATE (items, layout) ON suites TO realm_app;

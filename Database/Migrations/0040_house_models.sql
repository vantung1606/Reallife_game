-- The model of a small house (levels 1 and 2), chosen by its owner; 0 is the one it was handed over as.
ALTER TABLE homes ADD COLUMN house_model smallint NOT NULL DEFAULT 0 CHECK (house_model BETWEEN 0 AND 14);
GRANT UPDATE (house_model) ON homes TO realm_app;

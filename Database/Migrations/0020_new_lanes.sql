-- The city can open a new lane between two streets. Like every change for everybody, it is proposed and voted on.
ALTER TABLE city_proposals DROP CONSTRAINT city_proposals_kind_check;
ALTER TABLE city_proposals ADD CONSTRAINT city_proposals_kind_check CHECK (kind IN ('rezone','public','service','lane'));

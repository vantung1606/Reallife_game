-- Things happen in the streets, and players can call 113, 114 or 115. The tables have been there since 0007 and 0008; now they are used.
ALTER TABLE public_incidents ADD COLUMN about text NOT NULL DEFAULT '';
CREATE INDEX ix_incidents_recent ON public_incidents(created_at DESC);
CREATE INDEX ix_calls_caller_recent ON emergency_calls(caller_character_id, created_at DESC);
GRANT INSERT ON public_incidents, emergency_calls, violations, fines TO realm_app;
GRANT UPDATE (status, resolved_at) ON public_incidents TO realm_app;
GRANT UPDATE (status) ON emergency_calls TO realm_app;

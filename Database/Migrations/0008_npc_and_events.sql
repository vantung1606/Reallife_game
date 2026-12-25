CREATE TABLE npc_behaviors (
  code text PRIMARY KEY, role text NOT NULL, trigger_event text NOT NULL, priority smallint NOT NULL CHECK (priority BETWEEN 1 AND 100),
  behavior_tree jsonb NOT NULL, simulation_tier text NOT NULL CHECK (simulation_tier IN ('full','reduced','statistical')));
CREATE TABLE npc_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), npc_id uuid NOT NULL REFERENCES npc_profiles(id),
  start_minute smallint NOT NULL CHECK (start_minute BETWEEN 0 AND 1439), end_minute smallint NOT NULL CHECK (end_minute BETWEEN 1 AND 1440),
  activity text NOT NULL, location_id uuid REFERENCES locations(id), CHECK (end_minute > start_minute), UNIQUE (npc_id, start_minute));
CREATE INDEX ix_npc_schedules_location ON npc_schedules(location_id);
CREATE TABLE public_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK (kind IN ('crime','medical','fire','accident','disaster')),
  severity smallint NOT NULL CHECK (severity BETWEEN 1 AND 5), position point NOT NULL, violation_id uuid REFERENCES violations(id),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','responding','resolved')), created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz);
CREATE INDEX ix_incidents_open ON public_incidents(created_at) WHERE status <> 'resolved';
CREATE INDEX ix_incidents_violation ON public_incidents(violation_id);
CREATE TABLE emergency_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), caller_character_id uuid REFERENCES characters(id), incident_id uuid REFERENCES public_incidents(id),
  service text NOT NULL CHECK (service IN ('police','ambulance','fire','rescue')), position point NOT NULL,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','dispatched','arrived','closed','false_alarm')),
  assigned_npc_id uuid REFERENCES npc_profiles(id), created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_calls_open ON emergency_calls(service, created_at) WHERE status NOT IN ('closed','false_alarm');
CREATE INDEX ix_calls_caller ON emergency_calls(caller_character_id);
CREATE INDEX ix_calls_incident ON emergency_calls(incident_id);
CREATE INDEX ix_calls_npc ON emergency_calls(assigned_npc_id);
CREATE TABLE city_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL, title text NOT NULL, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
  config jsonb NOT NULL DEFAULT '{}', CHECK (ends_at > starts_at));
CREATE INDEX ix_city_events_time ON city_events(starts_at);

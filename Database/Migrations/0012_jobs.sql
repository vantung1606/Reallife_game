-- Paid work. Every job is a contract with the city until player businesses exist (employment.business_id IS NULL).
CREATE TABLE job_types (
  code text PRIMARY KEY, title text NOT NULL UNIQUE,
  hourly_wage bigint NOT NULL CHECK (hourly_wage > 0),          -- cents for one full shift, which counts as one paid hour
  tasks smallint NOT NULL CHECK (tasks BETWEEN 1 AND 20), task_seconds smallint NOT NULL CHECK (task_seconds BETWEEN 1 AND 60),
  energy_cost smallint NOT NULL CHECK (energy_cost BETWEEN 0 AND 100),
  skill_key text REFERENCES stat_definitions(key));
CREATE INDEX ix_job_types_skill ON job_types(skill_key);

-- One contract at a time; also makes simultaneous sign-ups safe.
CREATE UNIQUE INDEX ux_employment_active ON employment(character_id) WHERE ended_at IS NULL;

GRANT SELECT ON job_types TO realm_app;
GRANT INSERT ON employment, salaries TO realm_app;
GRANT UPDATE (level, hourly_wage, ended_at) ON employment TO realm_app;

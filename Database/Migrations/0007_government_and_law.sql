CREATE TABLE government_offices (
  code text PRIMARY KEY, title text NOT NULL, is_elected boolean NOT NULL, term_days int CHECK (term_days > 0),
  powers text[] NOT NULL DEFAULT '{}', location_id uuid REFERENCES locations(id), CHECK (is_elected = (term_days IS NOT NULL)));
CREATE INDEX ix_offices_location ON government_offices(location_id);
CREATE TABLE elections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), office_code text NOT NULL REFERENCES government_offices(code),
  opens_at timestamptz NOT NULL, closes_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','open','counted','annulled')), CHECK (closes_at > opens_at));
CREATE INDEX ix_elections_office ON elections(office_code);
CREATE TABLE election_candidates (
  election_id uuid NOT NULL REFERENCES elections(id), character_id uuid NOT NULL REFERENCES characters(id),
  manifesto text NOT NULL DEFAULT '', PRIMARY KEY (election_id, character_id));
CREATE INDEX ix_candidates_character ON election_candidates(character_id);
-- One vote per USER (not per character), so extra characters give no extra votes.
CREATE TABLE election_votes (
  election_id uuid NOT NULL, voter_user_id uuid NOT NULL REFERENCES users(id), candidate_character_id uuid NOT NULL,
  cast_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (election_id, voter_user_id),
  FOREIGN KEY (election_id, candidate_character_id) REFERENCES election_candidates(election_id, character_id));
CREATE INDEX ix_votes_candidate ON election_votes(election_id, candidate_character_id);
CREATE INDEX ix_votes_voter ON election_votes(voter_user_id);
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON election_votes FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TABLE office_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), office_code text NOT NULL REFERENCES government_offices(code),
  character_id uuid NOT NULL REFERENCES characters(id), election_id uuid REFERENCES elections(id),
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, CHECK (ends_at > starts_at));
CREATE INDEX ix_terms_office ON office_terms(office_code, starts_at DESC);
CREATE INDEX ix_terms_character ON office_terms(character_id);
CREATE INDEX ix_terms_election ON office_terms(election_id);
CREATE TABLE public_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), proposed_by uuid REFERENCES characters(id), title text NOT NULL, body text NOT NULL,
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','rejected','repealed')),
  effective_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_policies_proposer ON public_policies(proposed_by);
CREATE TABLE laws (
  code text PRIMARY KEY, title text NOT NULL, description text NOT NULL,
  severity smallint NOT NULL CHECK (severity BETWEEN 1 AND 5),
  min_fine bigint NOT NULL CHECK (min_fine >= 0), max_fine bigint NOT NULL,
  max_detention_minutes int NOT NULL DEFAULT 0 CHECK (max_detention_minutes BETWEEN 0 AND 60),
  appeal_window_hours int NOT NULL DEFAULT 72 CHECK (appeal_window_hours > 0),
  is_active boolean NOT NULL DEFAULT true, CHECK (max_fine >= min_fine));
CREATE TABLE violations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), law_code text NOT NULL REFERENCES laws(code),
  suspect_character_id uuid NOT NULL REFERENCES characters(id), victim_character_id uuid REFERENCES characters(id),
  location_id uuid REFERENCES locations(id), occurred_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'reported' CHECK (status IN ('reported','investigating','charged','convicted','acquitted','dismissed')));
CREATE INDEX ix_violations_suspect ON violations(suspect_character_id);
CREATE INDEX ix_violations_victim ON violations(victim_character_id);
CREATE INDEX ix_violations_law ON violations(law_code);
CREATE INDEX ix_violations_location ON violations(location_id);
CREATE TABLE evidence_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), violation_id uuid NOT NULL REFERENCES violations(id),
  type text NOT NULL CHECK (type IN ('server_event','witness','camera','transaction','item')),
  data jsonb NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_evidence_violation ON evidence_records(violation_id);
CREATE TRIGGER t_immutable BEFORE UPDATE OR DELETE ON evidence_records FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TABLE fines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), violation_id uuid NOT NULL REFERENCES violations(id),
  character_id uuid NOT NULL REFERENCES characters(id), amount bigint NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','paid','cancelled','refunded')),
  ledger_transaction_id uuid UNIQUE REFERENCES ledger_transactions(id), issued_at timestamptz NOT NULL DEFAULT now(), due_at timestamptz NOT NULL,
  CHECK ((status IN ('paid','refunded')) = (ledger_transaction_id IS NOT NULL)));
CREATE INDEX ix_fines_character ON fines(character_id, status);
CREATE INDEX ix_fines_violation ON fines(violation_id);
CREATE TABLE npc_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
  role text NOT NULL CHECK (role IN ('police','paramedic','doctor','soldier','firefighter','rescuer','traffic_officer','judge','clerk','banker','postal_worker','sanitation','utility_worker','civilian')),
  importance smallint NOT NULL DEFAULT 1 CHECK (importance BETWEEN 1 AND 5),
  home_location_id uuid REFERENCES locations(id), work_location_id uuid REFERENCES locations(id), is_active boolean NOT NULL DEFAULT true);
CREATE INDEX ix_npc_home ON npc_profiles(home_location_id);
CREATE INDEX ix_npc_work ON npc_profiles(work_location_id);
CREATE TABLE investigations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), violation_id uuid NOT NULL REFERENCES violations(id),
  lead_npc_id uuid REFERENCES npc_profiles(id), status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  findings text, opened_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz);
CREATE INDEX ix_investigations_violation ON investigations(violation_id);
CREATE INDEX ix_investigations_lead ON investigations(lead_npc_id);
CREATE TABLE appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), violation_id uuid NOT NULL UNIQUE REFERENCES violations(id),
  appellant_character_id uuid NOT NULL REFERENCES characters(id), grounds text NOT NULL CHECK (length(grounds) BETWEEN 10 AND 2000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','upheld','overturned')),
  created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz);
CREATE INDEX ix_appeals_appellant ON appeals(appellant_character_id);

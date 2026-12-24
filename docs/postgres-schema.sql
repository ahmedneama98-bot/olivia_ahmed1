-- Olivia: Patient Management ("المراجعين") — PostgreSQL schema (NOT wired).
-- The app currently persists to localStorage through the `Repo` layer in js/p6.js.
-- To migrate: re-implement Repo.patients / Repo.visits / Repo.sales.forPatient / Repo.audit
-- as async calls (REST or SQL) against these tables; the UI code only talks to Repo.

CREATE TABLE IF NOT EXISTS roles (
  id          text PRIMARY KEY,               -- manager | pharmacist | cashier | accountant
  label       text NOT NULL,
  can_view_health boolean NOT NULL DEFAULT false,
  can_delete_patient boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS users (
  id        text PRIMARY KEY,
  name      text NOT NULL,
  username  text UNIQUE NOT NULL,
  role_id   text NOT NULL REFERENCES roles(id),
  pin_hash  text NOT NULL
);

CREATE TABLE IF NOT EXISTS patients (
  id           text PRIMARY KEY,
  name         text NOT NULL,
  phone        text NOT NULL,                 -- normalized: 07XXXXXXXXX
  governorate  text,
  age          smallint CHECK (age IS NULL OR age BETWEEN 0 AND 130),
  gender       text CHECK (gender IN ('male','female') OR gender IS NULL),
  points       integer NOT NULL DEFAULT 0,
  spent        numeric(14,2) NOT NULL DEFAULT 0,
  credit_limit numeric(14,2) NOT NULL DEFAULT 0,
  created_at   date NOT NULL DEFAULT current_date,
  last_visit   date
);
-- prevents duplicate patients by phone number
CREATE UNIQUE INDEX IF NOT EXISTS patients_phone_uq ON patients (phone);
CREATE INDEX IF NOT EXISTS patients_name_idx ON patients (lower(name));

-- sensitive data kept apart so it can be restricted at the database level
CREATE TABLE IF NOT EXISTS patient_health (
  patient_id   text PRIMARY KEY REFERENCES patients(id) ON DELETE CASCADE,
  diseases     text,   -- chronic diseases
  allergies    text,   -- drug allergies (checked against the active ingredient in POS)
  medications  text,   -- current medications
  dosages      text,
  pharm_notes  text
);

CREATE TABLE IF NOT EXISTS patient_visits (
  id          text PRIMARY KEY,
  patient_id  text NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  visit_date  date NOT NULL,
  visit_time  text,
  type        text NOT NULL CHECK (type IN ('visit','purchase')),
  sale_id     text,
  note        text
);
CREATE INDEX IF NOT EXISTS patient_visits_pt_idx ON patient_visits (patient_id, visit_date DESC);

CREATE TABLE IF NOT EXISTS patient_prescriptions (
  id          text PRIMARY KEY,
  patient_id  text NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  rx_date     date NOT NULL,
  doctor      text,
  items       text NOT NULL,
  notes       text
);

CREATE TABLE IF NOT EXISTS patient_chronic_treatments (
  id          text PRIMARY KEY,
  patient_id  text NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  drug        text NOT NULL,
  every_days  integer NOT NULL,
  last_filled date NOT NULL
);

-- link sales to patients (existing sales table gets a nullable FK)
-- ALTER TABLE sales ADD COLUMN patient_id text REFERENCES patients(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS audit_log (
  id         bigserial PRIMARY KEY,
  at         timestamptz NOT NULL DEFAULT now(),
  user_id    text REFERENCES users(id),
  op         text NOT NULL,       -- add/edit/delete patient, view health data, print file ...
  details    text,
  status     text NOT NULL DEFAULT 'completed'   -- 'denied' for rejected access attempts
);

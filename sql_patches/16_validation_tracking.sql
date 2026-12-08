-- =============================================================
-- Validation tracking — studies, lot release, regulatory submissions
--
-- Adds three tables used by the Validation page (routers/validation.py):
--   validation_studies      — analytical / diagnostic validation studies,
--                             each with protocol, acceptance criteria,
--                             outcome and QM approval
--   lot_releases            — production lots moving through QC to
--                             release (QM sign-off required)
--   regulatory_submissions  — dossiers / applications to regulators
--                             (e.g. APHA, Defra, WOAH kit register)
--
-- Safe to re-run (IF NOT EXISTS / DROP CONSTRAINT IF EXISTS).
--
-- Usage:
--   docker cp 16_validation_tracking.sql labpm_db:/16.sql
--   docker compose exec db psql -U labpm_user labpm -f /16.sql
-- =============================================================

\echo 'Applying validation tracking tables...'

CREATE TABLE IF NOT EXISTS validation_studies (
    id                  SERIAL PRIMARY KEY,
    project_id          INTEGER      NOT NULL REFERENCES projects(id),
    study_code          VARCHAR(40)  NOT NULL UNIQUE,      -- e.g. TB-VAL-001
    title               VARCHAR(300) NOT NULL,
    study_type          VARCHAR(40)  NOT NULL DEFAULT 'other',
    protocol_ref        VARCHAR(120),                      -- document number / version
    owner_id            INTEGER      REFERENCES users(id),
    status              VARCHAR(30)  NOT NULL DEFAULT 'planned',
    planned_start       DATE,
    planned_end         DATE,
    actual_start        DATE,
    actual_end          DATE,
    sample_size         INTEGER,
    acceptance_criteria TEXT,
    result_summary      TEXT,
    outcome             VARCHAR(20),                       -- pass | fail | inconclusive
    approved_by         INTEGER      REFERENCES users(id),
    approved_at         TIMESTAMPTZ,
    notes               TEXT,
    created_by          INTEGER      REFERENCES users(id),
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

ALTER TABLE validation_studies DROP CONSTRAINT IF EXISTS validation_studies_type_check;
ALTER TABLE validation_studies ADD CONSTRAINT validation_studies_type_check CHECK (study_type IN (
    'limit_of_detection', 'analytical_specificity', 'cross_reactivity',
    'repeatability', 'reproducibility', 'interference', 'stability',
    'diagnostic_performance', 'field_trial', 'usability', 'other'));

ALTER TABLE validation_studies DROP CONSTRAINT IF EXISTS validation_studies_status_check;
ALTER TABLE validation_studies ADD CONSTRAINT validation_studies_status_check CHECK (status IN (
    'planned', 'protocol_draft', 'protocol_approved', 'in_progress',
    'data_review', 'complete', 'cancelled'));

ALTER TABLE validation_studies DROP CONSTRAINT IF EXISTS validation_studies_outcome_check;
ALTER TABLE validation_studies ADD CONSTRAINT validation_studies_outcome_check CHECK (
    outcome IS NULL OR outcome IN ('pass', 'fail', 'inconclusive'));

CREATE INDEX IF NOT EXISTS idx_validation_studies_project ON validation_studies(project_id);


CREATE TABLE IF NOT EXISTS lot_releases (
    id                  SERIAL PRIMARY KEY,
    project_id          INTEGER      NOT NULL REFERENCES projects(id),
    lot_number          VARCHAR(60)  NOT NULL UNIQUE,
    product_name        VARCHAR(200) NOT NULL,
    lot_type            VARCHAR(20)  NOT NULL DEFAULT 'pilot',   -- pilot | validation | commercial
    manufacture_date    DATE,
    expiry_date         DATE,
    quantity            INTEGER,
    unit                VARCHAR(30)  DEFAULT 'tests',
    status              VARCHAR(20)  NOT NULL DEFAULT 'in_production',
    qc_result_summary   TEXT,
    decision_by         INTEGER      REFERENCES users(id),
    decision_at         TIMESTAMPTZ,
    decision_notes      TEXT,
    notes               TEXT,
    created_by          INTEGER      REFERENCES users(id),
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

ALTER TABLE lot_releases DROP CONSTRAINT IF EXISTS lot_releases_status_check;
ALTER TABLE lot_releases ADD CONSTRAINT lot_releases_status_check CHECK (status IN (
    'in_production', 'qc_testing', 'on_hold', 'released', 'rejected'));

ALTER TABLE lot_releases DROP CONSTRAINT IF EXISTS lot_releases_type_check;
ALTER TABLE lot_releases ADD CONSTRAINT lot_releases_type_check CHECK (
    lot_type IN ('pilot', 'validation', 'commercial'));

CREATE INDEX IF NOT EXISTS idx_lot_releases_project ON lot_releases(project_id);


CREATE TABLE IF NOT EXISTS regulatory_submissions (
    id                  SERIAL PRIMARY KEY,
    project_id          INTEGER      NOT NULL REFERENCES projects(id),
    title               VARCHAR(300) NOT NULL,
    agency              VARCHAR(120) NOT NULL,             -- e.g. APHA, Defra, WOAH
    submission_type     VARCHAR(120),                      -- e.g. approval dossier, field-use permission
    reference_number    VARCHAR(120),
    owner_id            INTEGER      REFERENCES users(id),
    status              VARCHAR(30)  NOT NULL DEFAULT 'planning',
    target_date         DATE,
    submitted_date      DATE,
    decision_date       DATE,
    notes               TEXT,
    created_by          INTEGER      REFERENCES users(id),
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

ALTER TABLE regulatory_submissions DROP CONSTRAINT IF EXISTS regulatory_submissions_status_check;
ALTER TABLE regulatory_submissions ADD CONSTRAINT regulatory_submissions_status_check CHECK (status IN (
    'planning', 'drafting', 'submitted', 'under_review', 'info_requested',
    'approved', 'rejected', 'withdrawn'));

CREATE INDEX IF NOT EXISTS idx_regulatory_submissions_project ON regulatory_submissions(project_id);

\echo 'Validation tracking tables ready.'

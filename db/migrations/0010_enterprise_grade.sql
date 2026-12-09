BEGIN;

-- 1. Token versioning & supervisor branch scoping
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS branch_scope varchar(16) NOT NULL DEFAULT 'all',
  ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0;

-- 2. Optimistic concurrency control version on survey reports
ALTER TABLE survey_reports
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;

-- 3. Vehicle & damage photo evidence attachments
CREATE TABLE IF NOT EXISTS report_photos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id   uuid NOT NULL REFERENCES survey_reports(id) ON DELETE CASCADE,
  category    text NOT NULL DEFAULT 'damage',
  caption     text,
  mime_type   text NOT NULL,
  file_name   text NOT NULL,
  size_bytes  integer NOT NULL,
  data_bytes  bytea,
  uploaded_by uuid REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS report_photos_report_idx
  ON report_photos (report_id, created_at ASC);

-- 4. Performance indexes for fast plate/chassis/report search & SLA dashboards
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS reports_plate_trgm_idx
  ON survey_reports USING gin (upper(plate_no) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS reports_chassis_trgm_idx
  ON survey_reports USING gin (upper(chassis_no) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS reports_no_trgm_idx
  ON survey_reports USING gin (upper(report_no) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS reports_created_at_idx
  ON survey_reports (created_at DESC);

CREATE INDEX IF NOT EXISTS reports_finalized_at_idx
  ON survey_reports (finalized_at DESC) WHERE status = 'finalized';

COMMIT;

BEGIN;

-- Persistent async export jobs so multi-instance / container restarts preserve background exports
CREATE TABLE IF NOT EXISTS export_jobs (
  id            uuid PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  format        text NOT NULL,
  status        text NOT NULL DEFAULT 'queued',
  total_reports integer NOT NULL DEFAULT 0,
  filename      text NOT NULL,
  mime_type     text NOT NULL,
  payload_bytes bytea,
  error         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  completed_at  timestamptz,
  expires_at    timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS export_jobs_expires_idx
  ON export_jobs (expires_at);

CREATE INDEX IF NOT EXISTS export_jobs_user_created_idx
  ON export_jobs (user_id, created_at DESC);

COMMIT;

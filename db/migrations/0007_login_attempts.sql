CREATE TABLE IF NOT EXISTS login_attempts (
  username_hash text NOT NULL,
  source_hash text NOT NULL,
  failures integer NOT NULL DEFAULT 0 CHECK (failures >= 0),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (username_hash, source_hash)
);

CREATE INDEX IF NOT EXISTS login_attempts_updated_at_idx
  ON login_attempts (updated_at);

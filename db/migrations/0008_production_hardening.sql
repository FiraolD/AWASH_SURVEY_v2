BEGIN;

-- 1. Persistent distributed rate limits (login brute-force & API throttling)
CREATE TABLE IF NOT EXISTS rate_limits (
  key          text PRIMARY KEY,
  hits         integer NOT NULL DEFAULT 0,
  fails        jsonb NOT NULL DEFAULT '[]'::jsonb,
  reset_at     timestamptz,
  locked_until timestamptz,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_limits_locked_idx ON rate_limits (locked_until);

-- 2. Persistent system error logs for production diagnostics
CREATE TABLE IF NOT EXISTS system_error_logs (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at         timestamptz NOT NULL DEFAULT now(),
  level      text NOT NULL DEFAULT 'error',
  source     text NOT NULL DEFAULT 'server',
  message    text NOT NULL,
  stack      text,
  route      text,
  user_id    text,
  user_email text,
  meta       jsonb
);

CREATE INDEX IF NOT EXISTS system_error_logs_at_idx ON system_error_logs (at DESC);
CREATE INDEX IF NOT EXISTS system_error_logs_level_idx ON system_error_logs (level, at DESC);

-- 3. Immutable revision history snapshots whenever a finalized report is reopened
CREATE TABLE IF NOT EXISTS report_revisions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id   uuid NOT NULL REFERENCES survey_reports(id) ON DELETE CASCADE,
  revision_no integer NOT NULL,
  report_no   text,
  reason      text,
  reopened_by uuid REFERENCES users(id),
  reopened_at timestamptz NOT NULL DEFAULT now(),
  snapshot    jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS report_revisions_report_idx
  ON report_revisions (report_id, revision_no DESC);

-- 4. Update guard_report() trigger to support revision_no & revision_of tracking on reopen
CREATE OR REPLACE FUNCTION guard_report() RETURNS trigger
LANGUAGE plpgsql AS $f$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Only draft reports can be deleted (use void)';
    END IF;
    RETURN OLD;
  END IF;

  -- finalized -> void
  IF OLD.status = 'finalized' AND NEW.status = 'void' THEN
    RETURN NEW;
  END IF;

  -- finalized -> draft (reopen with revision increment)
  IF OLD.status = 'finalized' AND NEW.status = 'draft' THEN
    NEW.finalized_at := NULL;
    NEW.finalized_by := NULL;
    NEW.revision_no := GREATEST(COALESCE(NEW.revision_no, 0), COALESCE(OLD.revision_no, 0) + 1);
    NEW.revision_of := COALESCE(NEW.revision_of, OLD.revision_of, OLD.id);
    RETURN NEW;
  END IF;

  IF OLD.status <> 'draft' AND NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'finalized' AND NEW.status = 'void') THEN
    RAISE EXCEPTION 'Invalid status change % -> %', OLD.status, NEW.status;
  END IF;

  IF OLD.status <> 'draft' AND
     (to_jsonb(NEW) - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'updated_at') THEN
    RAISE EXCEPTION 'Report % is % and cannot be edited', OLD.id, OLD.status;
  END IF;

  RETURN NEW;
END $f$;

COMMIT;

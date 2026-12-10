BEGIN;

-- Speed up custom-parts & auto-promote lookups against normalized part translations
CREATE INDEX IF NOT EXISTS part_translations_name_norm_idx
  ON part_translations (name_norm);

-- Speed up active parts listing & catalog sorting
CREATE INDEX IF NOT EXISTS parts_active_usage_idx
  ON parts (is_active, usage_count DESC, created_at DESC);

-- Speed up reports listing, branch monthly aggregates, SLA stats, and finalized exports
CREATE INDEX IF NOT EXISTS reports_status_created_idx
  ON survey_reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS reports_branch_status_date_idx
  ON survey_reports (branch_id, status, report_date);

CREATE INDEX IF NOT EXISTS reports_surveyor_created_idx
  ON survey_reports (surveyor_id, created_at DESC);

-- Speed up unmatched custom parts review queue & threshold scans
CREATE INDEX IF NOT EXISTS report_items_unmatched_idx
  ON report_items (created_at DESC)
  WHERE part_id IS NULL;

-- Speed up audit trail chronological pagination
CREATE INDEX IF NOT EXISTS audit_log_at_desc_idx
  ON audit_log (at DESC);

COMMIT;

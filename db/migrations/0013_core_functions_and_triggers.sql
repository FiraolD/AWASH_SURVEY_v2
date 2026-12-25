-- Functions and triggers that existed only in hand-built databases.

CREATE OR REPLACE FUNCTION next_report_no(p_branch integer) RETURNS text
LANGUAGE plpgsql AS $f$
DECLARE y integer := extract(year FROM now())::integer; n integer; c text;
BEGIN
  INSERT INTO report_counters (branch_id, year, last_no) VALUES (p_branch, y, 1)
  ON CONFLICT (branch_id, year) DO UPDATE SET last_no = report_counters.last_no + 1
  RETURNING last_no INTO n;
  SELECT code INTO c FROM branches WHERE id = p_branch;
  RETURN c || '-' || y || '-' || lpad(n::text, 5, '0');
END $f$;

CREATE OR REPLACE FUNCTION finalize_report(p_report uuid, p_user uuid) RETURNS survey_reports
LANGUAGE plpgsql AS $f$
DECLARE r survey_reports;
BEGIN
  SELECT * INTO r FROM survey_reports WHERE id = p_report FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Report not found'; END IF;
  IF r.status <> 'draft' THEN RAISE EXCEPTION 'Report is already %', r.status; END IF;
  IF NOT EXISTS (SELECT 1 FROM report_items WHERE report_id = p_report) THEN
    RAISE EXCEPTION 'Add at least one part before finalizing';
  END IF;
  UPDATE survey_reports
     SET status = 'finalized',
         report_no = COALESCE(report_no, next_report_no(branch_id)),
         finalized_at = now(), finalized_by = p_user
   WHERE id = p_report
   RETURNING * INTO r;
  UPDATE parts SET usage_count = usage_count + 1
   WHERE id IN (SELECT DISTINCT part_id FROM report_items
                 WHERE report_id = p_report AND part_id IS NOT NULL);
  RETURN r;
END $f$;

CREATE OR REPLACE FUNCTION guard_items() RETURNS trigger
LANGUAGE plpgsql AS $f$
DECLARE st report_status;
BEGIN
  -- set only inside the restore transaction
  IF current_setting('app.restoring', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  -- linking a custom entry to the catalogue changes nothing on the report itself
  IF TG_OP = 'UPDATE' AND OLD.part_id IS NULL
     AND (to_jsonb(NEW) - 'part_id') = (to_jsonb(OLD) - 'part_id') THEN
    RETURN NEW;
  END IF;
  SELECT status INTO st FROM survey_reports
   WHERE id = COALESCE(NEW.report_id, OLD.report_id);
  IF st IS NOT NULL AND st <> 'draft' THEN
    RAISE EXCEPTION 'Items of a % report cannot be changed', st;
  END IF;
  RETURN COALESCE(NEW, OLD);
END $f$;

CREATE OR REPLACE FUNCTION refresh_part_search() RETURNS trigger
LANGUAGE plpgsql AS $f$
DECLARE pid uuid := COALESCE(NEW.part_id, OLD.part_id);
BEGIN
  UPDATE parts SET search_text = COALESCE((
      SELECT string_agg(name_norm, ' | ' ORDER BY lang)
      FROM part_translations WHERE part_id = pid), '')
  WHERE id = pid;
  RETURN NULL;
END $f$;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $f$
BEGIN NEW.updated_at := now(); RETURN NEW; END $f$;

DROP TRIGGER IF EXISTS reports_guard ON survey_reports;
CREATE TRIGGER reports_guard BEFORE UPDATE OR DELETE ON survey_reports
  FOR EACH ROW EXECUTE FUNCTION guard_report();

DROP TRIGGER IF EXISTS items_guard ON report_items;
CREATE TRIGGER items_guard BEFORE INSERT OR UPDATE OR DELETE ON report_items
  FOR EACH ROW EXECUTE FUNCTION guard_items();

DROP TRIGGER IF EXISTS part_translations_search ON part_translations;
CREATE TRIGGER part_translations_search AFTER INSERT OR UPDATE OR DELETE ON part_translations
  FOR EACH ROW EXECUTE FUNCTION refresh_part_search();

DROP TRIGGER IF EXISTS reports_updated ON survey_reports;
CREATE TRIGGER reports_updated BEFORE UPDATE ON survey_reports
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS parts_updated ON parts;
CREATE TRIGGER parts_updated BEFORE UPDATE ON parts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS parts_search_trgm_idx ON parts USING gin (search_text gin_trgm_ops);

-- Hand-built databases have no foreign key here, so discarding a draft left its
-- items behind. NOT VALID leaves existing rows unchecked.
DO $f$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conrelid = 'report_items'::regclass AND contype = 'f'
                    AND confrelid = 'survey_reports'::regclass) THEN
    ALTER TABLE report_items ADD CONSTRAINT report_items_report_fk
      FOREIGN KEY (report_id) REFERENCES survey_reports(id) ON DELETE CASCADE NOT VALID;
  END IF;
END $f$;

-- Hand-built databases created this table without the column.
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES users(id);

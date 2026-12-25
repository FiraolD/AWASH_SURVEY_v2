-- Bring hand-built databases up to the same keys as a new one.
-- Rows that would break a key are preserved, not thrown away.

-- /api/health reports the server unhealthy without it
CREATE EXTENSION IF NOT EXISTS citext;

-- 1. Items left behind by discarded drafts move to an archive table.
CREATE TABLE IF NOT EXISTS report_items_orphaned (
  LIKE report_items,
  archived_at timestamptz NOT NULL DEFAULT now()
);

WITH moved AS (
  DELETE FROM report_items i
   WHERE NOT EXISTS (SELECT 1 FROM survey_reports r WHERE r.id = i.report_id)
  RETURNING i.*
)
INSERT INTO report_items_orphaned SELECT moved.*, now() FROM moved;

-- 2. Accounts that reports still point to, but that no longer exist, come back
--    as inactive placeholders that cannot sign in.
INSERT INTO users (id, username, email, password_hash, full_name, role, is_active)
SELECT m.id,
       'deleted-' || left(m.id::text, 8),
       'deleted-' || m.id::text || '@invalid.local',
       '!',
       'Deleted user',
       'surveyor',
       false
  FROM (
        SELECT surveyor_id AS id FROM survey_reports
        UNION SELECT finalized_by FROM survey_reports
        UNION SELECT created_by FROM parts
        UNION SELECT reopened_by FROM report_revisions
        UNION SELECT uploaded_by FROM report_photos
        UNION SELECT updated_by FROM app_settings
       ) m
 WHERE m.id IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = m.id);

-- 3. Foreign keys and unique keys, added only where missing.
DO $f$
DECLARE k record;
BEGIN
  FOR k IN SELECT * FROM (VALUES
    ('users','branch_id','branches','id',''),
    ('parts','created_by','users','id',''),
    ('part_translations','part_id','parts','id',' ON DELETE CASCADE'),
    ('part_translations','lang','languages','code',''),
    ('report_counters','branch_id','branches','id',''),
    ('survey_reports','branch_id','branches','id',''),
    ('survey_reports','surveyor_id','users','id',''),
    ('survey_reports','finalized_by','users','id',''),
    ('survey_reports','print_lang','languages','code',''),
    ('report_items','report_id','survey_reports','id',' ON DELETE CASCADE'),
    ('report_items','part_id','parts','id','')
  ) AS v(tbl, col, ref, refcol, extra)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
       WHERE c.conrelid = k.tbl::regclass AND c.contype = 'f' AND a.attname = k.col
    ) THEN
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I (%I)%s',
                     k.tbl, k.tbl || '_' || k.col || '_fk', k.col, k.ref, k.refcol, k.extra);
    END IF;
  END LOOP;

  -- added as NOT VALID by 0013; the orphans are gone now
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'report_items_report_fk' AND NOT convalidated) THEN
    ALTER TABLE report_items VALIDATE CONSTRAINT report_items_report_fk;
  END IF;

  FOR k IN SELECT * FROM (VALUES
    ('users','email'),
    ('branches','code'),
    ('parts','code'),
    ('survey_reports','report_no')
  ) AS v(tbl, col)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_index i
        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
       WHERE i.indrelid = k.tbl::regclass AND i.indisunique AND i.indnkeyatts = 1
         AND a.attname = k.col
    ) THEN
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I UNIQUE (%I)',
                     k.tbl, k.tbl || '_' || k.col || '_key', k.col);
    END IF;
  END LOOP;
END $f$;

CREATE UNIQUE INDEX IF NOT EXISTS items_position_uq
  ON report_items (report_id, action, position);

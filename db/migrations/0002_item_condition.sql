BEGIN;

-- New enums
DO $$ BEGIN
  CREATE TYPE item_condition AS ENUM ('new', 'used');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE item_origin AS ENUM ('genuine', 'local');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Add columns (nullable for now so backfill can run)
ALTER TABLE report_items
  ADD COLUMN IF NOT EXISTS condition item_condition,
  ADD COLUMN IF NOT EXISTS origin item_origin;

-- Backfill existing replace items — they predate this feature.
-- 'new' is the safer default; admins can correct individual rows later.
UPDATE report_items
SET condition = 'new'
WHERE action = 'replace' AND condition IS NULL;

-- Now enforce: replace items always have a condition; repair items never do
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'items_condition_chk'
      AND conrelid = 'report_items'::regclass
  ) THEN
    ALTER TABLE report_items
      ADD CONSTRAINT items_condition_chk
        CHECK (
          (action = 'replace' AND condition IS NOT NULL)
          OR (action = 'repair' AND condition IS NULL)
        );
  END IF;
END $$;

-- Origin is only meaningful for replace items
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'items_origin_chk'
      AND conrelid = 'report_items'::regclass
  ) THEN
    ALTER TABLE report_items
      ADD CONSTRAINT items_origin_chk
        CHECK (origin IS NULL OR action = 'replace');
  END IF;
END $$;

COMMIT;
BEGIN;

-- ---------------------------------------------------------------------
-- 1. audit_row(): never store password hashes (the "changes" column of an
--    UPDATE used to contain the raw old/new rows, hashes included), and
--    log password resets even when nothing else changed.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION audit_row() RETURNS trigger
LANGUAGE plpgsql AS $f$
DECLARE
  rec_old      jsonb;
  rec_new      jsonb;
  full_old     jsonb;
  full_new     jsonb;
  diff         jsonb;
  actor        uuid;
  actor_email  text;
  ignore_keys  text[] := ARRAY['updated_at'];
BEGIN
  actor       := NULLIF(current_setting('app.user_id', true), '')::uuid;
  actor_email := NULLIF(current_setting('app.user_email', true), '');

  -- DELETE
  IF TG_OP = 'DELETE' THEN
    rec_old := to_jsonb(OLD) - ignore_keys;
    IF TG_TABLE_NAME = 'users' THEN
      rec_old := rec_old - 'password_hash';
    END IF;

    INSERT INTO audit_log (actor_id, actor_email, entity, entity_id, action, changes, row_pk)
    VALUES (
      actor, actor_email, TG_TABLE_NAME, rec_old->>'id', 'DELETE', rec_old,
      jsonb_build_object('id', rec_old->>'id')
    );
    RETURN OLD;
  END IF;

  -- INSERT
  IF TG_OP = 'INSERT' THEN
    rec_new := to_jsonb(NEW) - ignore_keys;
    IF TG_TABLE_NAME = 'users' THEN
      rec_new := rec_new - 'password_hash';
    END IF;

    INSERT INTO audit_log (actor_id, actor_email, entity, entity_id, action, changes, row_pk)
    VALUES (
      actor, actor_email, TG_TABLE_NAME, rec_new->>'id', 'INSERT', rec_new,
      jsonb_build_object('id', rec_new->>'id')
    );
    RETURN NEW;
  END IF;

  -- UPDATE
  rec_old  := to_jsonb(OLD) - ignore_keys;
  rec_new  := to_jsonb(NEW) - ignore_keys;
  full_old := to_jsonb(OLD);
  full_new := to_jsonb(NEW);

  IF TG_TABLE_NAME = 'users' THEN
    -- a changed password shows up as a marker, never as the hash itself
    IF OLD.password_hash IS DISTINCT FROM NEW.password_hash THEN
      rec_new := rec_new || jsonb_build_object('password_changed', to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SS'));
    END IF;
    rec_old  := rec_old  - 'password_hash';
    rec_new  := rec_new  - 'password_hash';
    full_old := full_old - 'password_hash';
    full_new := full_new - 'password_hash';
  END IF;

  -- search_text on parts is maintained by the part_translations trigger
  IF TG_TABLE_NAME = 'parts' THEN
    rec_old := rec_old - 'search_text';
    rec_new := rec_new - 'search_text';
  END IF;

  -- Skip no-op updates (idempotent saves, trigger-only writes)
  IF rec_old = rec_new THEN
    RETURN NEW;
  END IF;

  SELECT jsonb_object_agg(
           key,
           jsonb_build_object('from', rec_old->key, 'to', rec_new->key)
         )
  INTO diff
  FROM jsonb_object_keys(rec_new) AS key
  WHERE rec_new->key IS DISTINCT FROM rec_old->key;

  INSERT INTO audit_log (actor_id, actor_email, entity, entity_id, action, changes, diff, row_pk)
  VALUES (
    actor, actor_email, TG_TABLE_NAME, rec_new->>'id', 'UPDATE',
    jsonb_build_object('old', full_old, 'new', full_new),
    diff,
    jsonb_build_object('id', rec_new->>'id')
  );
  RETURN NEW;
END $f$;

-- ---------------------------------------------------------------------
-- 2. Scrub hashes that were already written to the log
-- ---------------------------------------------------------------------
UPDATE audit_log
SET changes = jsonb_build_object(
      'old', (changes->'old') - 'password_hash',
      'new', (changes->'new') - 'password_hash')
WHERE entity = 'users'
  AND action = 'UPDATE'
  AND changes ? 'old'
  AND changes ? 'new'
  AND ((changes->'old') ? 'password_hash' OR (changes->'new') ? 'password_hash');

COMMIT;

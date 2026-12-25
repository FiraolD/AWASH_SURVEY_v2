/**
 * Runs only when TEST_DATABASE_URL points at a disposable, migrated database.
 * It ERASES that database.
 */
import assert from "node:assert/strict";
import test from "node:test";

const url = process.env.TEST_DATABASE_URL;

test("finalize, lock, back up and restore on PostgreSQL", { skip: !url }, async () => {
  process.env.DATABASE_URL = url;
  process.env.DATABASE_SSL = "disable";
  const { pool } = await import("../db/client");
  const { createDatabaseBackup, restoreDatabaseBackup } = await import(
    "../src/server/system/healthAndBackup"
  );
  const q = async (text: string, values: unknown[] = []) =>
    (await pool.query(text, values)).rows;

  await q(`TRUNCATE audit_log, app_settings, users, branches, languages, parts,
           survey_reports, report_counters RESTART IDENTITY CASCADE`);
  await q("INSERT INTO languages (code, name, native_name) VALUES ('am','Amharic','አማርኛ')");
  const [{ id: branch }] = await q(
    "INSERT INTO branches (code, names) VALUES ('HQ', '{\"en\":\"HQ\"}') RETURNING id",
  );
  const [{ id: user }] = await q(
    `INSERT INTO users (username, email, password_hash, full_name, role, branch_id, branch_scope)
     VALUES ('admin','a@example.test','x','Admin','admin',$1,'branch') RETURNING id`,
    [branch],
  );
  const [{ id: report }] = await q(
    "INSERT INTO survey_reports (branch_id, surveyor_id) VALUES ($1,$2) RETURNING id",
    [branch, user],
  );
  await q(
    `INSERT INTO report_items (report_id, action, position, names, condition)
     VALUES ($1,'replace',1,'{"en":"Bumper"}','new')`,
    [report],
  );
  await q(
    `INSERT INTO report_photos (report_id, mime_type, file_name, size_bytes, data_bytes)
     VALUES ($1,'image/png','p.png',4,$2)`,
    [report, Buffer.from([1, 2, 3, 4])],
  );
  await q(
    "INSERT INTO report_revisions (report_id, revision_no, snapshot) VALUES ($1,1,'{}')",
    [report],
  );
  await q("INSERT INTO app_settings (key, value) VALUES ('k','{\"a\":1}')");

  await q("SELECT finalize_report($1,$2)", [report, user]);
  await assert.rejects(q("UPDATE survey_reports SET model='x' WHERE id=$1", [report]), /cannot be edited/);
  await assert.rejects(q("DELETE FROM report_items WHERE report_id=$1", [report]), /cannot be changed/);
  const [{ id: part }] = await q("INSERT INTO parts DEFAULT VALUES RETURNING id");
  await q("UPDATE report_items SET part_id=$1 WHERE report_id=$2", [part, report]);

  const actor = { id: user, email: "a@example.test" };
  const { payload } = await createDatabaseBackup(actor);
  const file = JSON.parse(JSON.stringify(payload));

  const old = structuredClone(file);
  delete old.tables.report_photos;
  await assert.rejects(restoreDatabaseBackup(old, actor), /would erase/);

  await q("DELETE FROM app_settings");
  // an item left behind by a discarded draft must not block the restore
  file.tables.report_items.push({
    ...file.tables.report_items[0],
    id: "00000000-0000-4000-8000-000000000001",
    reportId: "00000000-0000-4000-8000-000000000002",
  });
  await restoreDatabaseBackup(file, actor);

  const [photo] = await q("SELECT data_bytes FROM report_photos");
  assert.deepEqual([...photo.data_bytes], [1, 2, 3, 4]);
  assert.equal((await q("SELECT * FROM report_revisions")).length, 1);
  assert.equal((await q("SELECT * FROM report_items")).length, 1);
  assert.equal((await q("SELECT * FROM app_settings")).length, 1);
  assert.equal((await q("SELECT status FROM survey_reports"))[0].status, "finalized");
  assert.equal((await q("SELECT branch_scope FROM users"))[0].branch_scope, "branch");
  await pool.end();
});

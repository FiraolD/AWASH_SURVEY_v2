#!/usr/bin/env node
// Restore a backup into an EMPTY database; the live one is never touched.
//   npm run db:restore -- backups/file.dump postgres://user:pass@host:5432/survey_restored
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { pgEnv, run } from "./pg-tools.mjs";

const [file, target] = process.argv.slice(2);
if (!file || !target || !existsSync(file)) {
  console.error("Usage: npm run db:restore -- <backup.dump> <URL of an empty database>");
  process.exit(1);
}
const env = pgEnv(target);

try {
  const tables = execFileSync(
    process.env.PSQL || "psql",
    ["-Atc", "select count(*) from pg_tables where schemaname = 'public'"],
    { env, encoding: "utf8" },
  ).trim();
  if (tables !== "0") {
    throw new Error(`Refusing: the target already has ${tables} tables. Create a new, empty database.`);
  }
  run(
    process.env.PG_RESTORE || "pg_restore",
    ["--no-owner", "--no-privileges", "--exit-on-error", "--single-transaction", `--dbname=${env.PGDATABASE}`, file],
    env,
  );
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
console.log("Restore complete. Point DATABASE_URL at this database and restart the app.");

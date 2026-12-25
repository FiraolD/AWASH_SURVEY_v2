#!/usr/bin/env node
// Full database backup (pg_dump custom format). Works on Windows and Linux.
//   npm run db:backup
//   BACKUP_DIR=/srv/backups BACKUP_KEEP_DAYS=30 npm run db:backup
import "dotenv/config";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { pgEnv, run } from "./pg-tools.mjs";

const dir = process.env.BACKUP_DIR || "backups";
const keepDays = Number(process.env.BACKUP_KEEP_DAYS ?? 14);
mkdirSync(dir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const file = join(dir, `awash_survey_${stamp}.dump`);
const partial = `${file}.partial`;
const env = pgEnv(process.env.DATABASE_URL);

try {
  run(process.env.PG_DUMP || "pg_dump", ["--format=custom", "--no-owner", "--no-privileges", `--file=${partial}`], env);
  // a dump that cannot be listed is not a backup
  run(process.env.PG_RESTORE || "pg_restore", ["--list", partial], env, spawnSync, "ignore");
} catch (err) {
  rmSync(partial, { force: true });
  console.error(err.message);
  process.exit(1);
}
renameSync(partial, file);
console.log(`Backup written: ${file} (${(statSync(file).size / 1048576).toFixed(1)} MB)`);

// prune only after a successful backup
if (keepDays > 0) {
  const cutoff = Date.now() - keepDays * 86_400_000;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (/^awash_survey_.*\.dump$/.test(name) && path !== file && statSync(path).mtimeMs < cutoff) {
      rmSync(path);
      console.log(`Removed old backup: ${name}`);
    }
  }
}

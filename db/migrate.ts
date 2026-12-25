import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { Pool } from "pg";

// db/migrate.ts → ../.env is the project root (optional if env vars are injected by container/CI)
const here = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(here, "..", ".env");
if (existsSync(envPath)) {
  config({ path: envPath });
}

const dbUrl = process.env.DATABASE_URL?.trim();
if (!dbUrl) {
  console.error("DATABASE_URL is not set (checked environment and", envPath, ")");
  process.exit(1);
}

// Log the URL with the password masked so you can see what's being used
const safeUrl = dbUrl.replace(/:[^:@/]+@/, ":***@");
console.log("Using database:", safeUrl);

const rawSsl = process.env.DATABASE_SSL?.trim().toLowerCase();
const useSsl =
  rawSsl === "require" ||
  rawSsl === "verify-full" ||
  dbUrl.includes("sslmode=require") ||
  dbUrl.includes("sslmode=verify-full");
const rejectUnauthorized =
  rawSsl === "verify-full" || dbUrl.includes("sslmode=verify-full");

async function main() {
  const dir = join(process.cwd(), "db", "migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  if (files.length === 0) {
    console.warn("No .sql files found in", dir);
    return;
  }

  const pool = new Pool({
    connectionString: dbUrl,
    ...(useSsl ? { ssl: { rejectUnauthorized } } : {}),
  });
  const client = await pool.connect();

  try {
    await client.query("SELECT pg_advisory_lock(hashtext('awash_migrate'))");
    await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        name       text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    // A database built by hand already has the initial tables: record that
    // migration as applied instead of failing on "already exists".
    const { rows } = await client.query(
      "SELECT to_regclass('public.survey_reports') IS NOT NULL AS built",
    );
    if (rows[0]?.built) {
      await client.query(
        "INSERT INTO _migrations(name) VALUES ('0000_orange_chamber.sql') ON CONFLICT DO NOTHING",
      );
    }

    for (const f of files) {
      const { rowCount } = await client.query(
        "SELECT 1 FROM _migrations WHERE name = $1",
        [f],
      );
      if (rowCount) {
        console.log(`↷ ${f} (already applied)`);
        continue;
      }

      const sql = readFileSync(join(dir, f), "utf8");
      console.log(`▶ ${f}`);

      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO _migrations(name) VALUES ($1)", [f]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    console.log("✓ migrations complete");
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("✗ migration failed:", err.message ?? err);
  process.exit(1);
});
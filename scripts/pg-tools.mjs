import { spawnSync } from "node:child_process";

/** Connection settings as PG* variables, so the password never appears in a process list. */
export function pgEnv(url) {
  if (!url) {
    console.error("No database URL given (set DATABASE_URL).");
    process.exit(1);
  }
  const u = new URL(url);
  const env = {
    ...process.env,
    PGHOST: decodeURIComponent(u.hostname),
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
  };
  const ssl = u.searchParams.get("sslmode") || process.env.DATABASE_SSL;
  if (ssl) env.PGSSLMODE = ssl;
  return env;
}

export function run(command, args, env, spawn = spawnSync, stdout = "inherit") {
  const result = spawn(command, args, { env, stdio: ["ignore", stdout, "inherit"] });
  if (result.error) throw new Error(`Cannot run ${command}: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${command} failed with exit code ${result.status}`);
}

// Environment validation with safe preview fallbacks when .env is not configured.

function optional(name: string): string | undefined {
  const v = process.env[name];
  if (typeof v !== "string" || v.length === 0) return undefined;
  return v;
}

const NODE_ENV = (process.env.NODE_ENV ?? "development") as
  | "development"
  | "test"
  | "production";

const FALLBACK_AUTH_SECRET =
  "awash-survey-preview-fallback-secret-key-9f3c7e1a5b2d8f046c1e9a3b7d5f2048";

const rawSecret = optional("AUTH_SECRET");
const isValidSecret =
  Boolean(rawSecret) &&
  !rawSecret!.startsWith("change-me") &&
  !rawSecret!.includes("dev-only") &&
  !rawSecret!.startsWith("awash-survey-preview-fallback-secret-key") &&
  rawSecret!.length >= 32;

const isProductionBuild =
  process.env.NEXT_PHASE === "phase-production-build";
if (!isValidSecret && NODE_ENV === "production" && !isProductionBuild) {
  throw new Error(
    "AUTH_SECRET must be configured with a unique, random value of at least 32 characters in production.",
  );
}
const AUTH_SECRET = isValidSecret ? rawSecret! : FALLBACK_AUTH_SECRET;
if (!isValidSecret && NODE_ENV !== "production") {
  console.warn(
    "[env] AUTH_SECRET is unset or weak; using a development-only fallback.",
  );
  process.env.AUTH_SECRET = AUTH_SECRET;
}

// Clear stale localhost AUTH_URL (e.g., http://localhost:3099 from upstream .env)
// so NextAuth trustHost uses the incoming request Host / X-Forwarded-Host header.
const rawAuthUrl = optional("AUTH_URL");
const isStaleLocalUrl =
  Boolean(rawAuthUrl) &&
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(rawAuthUrl!);

if (isStaleLocalUrl && typeof process !== "undefined" && process.env) {
  delete process.env.AUTH_URL;
  delete process.env.NEXTAUTH_URL;
}

const AUTH_URL = isStaleLocalUrl ? undefined : rawAuthUrl;
const DATABASE_URL = optional("DATABASE_URL") ?? "";
const ALLOW_SQL_CONSOLE = optional("ALLOW_SQL_CONSOLE") === "true";

const DEFAULT_LOCALE = (optional("DEFAULT_LOCALE") ?? "am") as
  | "en"
  | "am"
  | "om";

export const env = {
  DATABASE_URL,
  AUTH_SECRET,
  AUTH_URL,
  AUTH_TRUST_HOST: optional("AUTH_TRUST_HOST") ?? "true",
  NODE_ENV,
  NEXT_PUBLIC_APP_NAME: optional("NEXT_PUBLIC_APP_NAME") ?? "Awash Survey",
  DEFAULT_LOCALE,
  ALLOW_SQL_CONSOLE,
} as const;

export type Env = typeof env;
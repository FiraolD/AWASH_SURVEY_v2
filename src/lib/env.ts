// Environment validation with safe preview/dev fallbacks and strict production checks.

function optional(name: string): string | undefined {
  const v = process.env[name];
  if (typeof v !== "string" || v.trim().length === 0) return undefined;
  return v.trim();
}

const FALLBACK_AUTH_SECRET =
  "awash-survey-preview-fallback-secret-key-9f3c7e1a5b2d8f046c1e9a3b7d5f2048";

const rawSecret = optional("AUTH_SECRET");
const isValidSecret =
  Boolean(rawSecret) &&
  !rawSecret!.startsWith("change-me") &&
  !rawSecret!.includes("dev-only") &&
  !rawSecret!.startsWith("awash-survey-preview-fallback") &&
  rawSecret!.length >= 32;

const AUTH_SECRET = isValidSecret ? rawSecret! : FALLBACK_AUTH_SECRET;
if (!isValidSecret && typeof process !== "undefined" && process.env) {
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
const APP_URL = optional("APP_URL");
const DATABASE_URL = optional("DATABASE_URL") ?? "";
const SQL_CONSOLE_DATABASE_URL = optional("SQL_CONSOLE_DATABASE_URL");
const ALLOW_SQL_CONSOLE = optional("ALLOW_SQL_CONSOLE") === "true";
const ALLOW_MOCK_DB_IN_PROD = optional("ALLOW_MOCK_DB_IN_PROD") === "true";
const TRUST_PROXY_HEADERS = optional("TRUST_PROXY_HEADERS") === "true";
const rawSessionHours = optional("SESSION_HOURS");
const parsedSessionHours = Number(rawSessionHours ?? 12);
const isValidSessionHours =
  Number.isFinite(parsedSessionHours) &&
  parsedSessionHours > 0 &&
  parsedSessionHours <= 720;
const SESSION_HOURS = isValidSessionHours ? parsedSessionHours : 12;
const NODE_ENV = (process.env.NODE_ENV ?? "development") as
  | "development"
  | "test"
  | "production";

const DEFAULT_LOCALE = (optional("DEFAULT_LOCALE") ?? "am") as
  | "en"
  | "am"
  | "om";

const rawSsl = optional("DATABASE_SSL")?.toLowerCase();
const DATABASE_SSL: "disable" | "require" | "verify-full" =
  rawSsl === "verify-full" || DATABASE_URL.includes("sslmode=verify-full")
    ? "verify-full"
    : rawSsl === "require" || DATABASE_URL.includes("sslmode=require")
      ? "require"
      : "disable";

const rawSameSite = optional("AUTH_COOKIE_SAMESITE")?.toLowerCase();
const AUTH_COOKIE_SAMESITE: "lax" | "strict" | "none" =
  process.env.K_SERVICE
    ? "none"
    : rawSameSite === "strict"
      ? "strict"
      : rawSameSite === "none"
        ? "none"
        : "lax";

const ERROR_WEBHOOK_URL = optional("ERROR_WEBHOOK_URL");

export function isProductionRuntime(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  );
}

/**
 * Throws at server startup when running in production without real secrets / database,
 * unless ALLOW_MOCK_DB_IN_PROD=true is explicitly set for preview/staging containers.
 */
export function assertProductionSecurityConfig(): void {
  if (!isProductionRuntime() || ALLOW_MOCK_DB_IN_PROD) return;

  const problems: string[] = [];
  if (!isValidSecret) {
    problems.push(
      "AUTH_SECRET must be set to a random value >= 32 characters in production.",
    );
  }
  if (!isValidSessionHours) {
    problems.push("SESSION_HOURS must be a positive number no greater than 720.");
  }
  if (!DATABASE_URL) {
    problems.push("DATABASE_URL must be configured in production.");
  }
  if (!process.env.K_SERVICE) {
    if (!APP_URL) {
      problems.push(
        "APP_URL must be set to the public origin (e.g. https://survey.example.com) in production.",
      );
    } else if (
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(APP_URL)
    ) {
      problems.push(
        "APP_URL must not point to localhost/127.0.0.1 in production.",
      );
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `[security] Production startup aborted due to invalid configuration:\n- ${problems.join("\n- ")}`,
    );
  }
}

export const env = {
  DATABASE_URL,
  DATABASE_SSL,
  SQL_CONSOLE_DATABASE_URL,
  AUTH_SECRET,
  AUTH_SECRET_IS_CUSTOM: isValidSecret,
  AUTH_URL,
  APP_URL,
  AUTH_TRUST_HOST: optional("AUTH_TRUST_HOST") ?? "true",
  AUTH_COOKIE_SAMESITE,
  SESSION_HOURS,
  TRUST_PROXY_HEADERS,
  NODE_ENV,
  NEXT_PUBLIC_APP_NAME: optional("NEXT_PUBLIC_APP_NAME") ?? "Awash Survey",
  DEFAULT_LOCALE,
  ALLOW_SQL_CONSOLE,
  ALLOW_MOCK_DB_IN_PROD,
  ERROR_WEBHOOK_URL,
} as const;

export type Env = typeof env;
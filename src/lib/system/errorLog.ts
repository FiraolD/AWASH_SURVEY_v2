export type ErrorLogLevel = "error" | "warn";

export interface ErrorLogEntry {
  id: string;
  timestamp: string;
  level: ErrorLogLevel;
  source: string;
  message: string;
  stack: string | null;
  route: string | null;
  userId: string | null;
  userEmail: string | null;
  meta: Record<string, unknown> | null;
}

export interface ErrorLogSummary {
  total: number;
  errorCount: number;
  warnCount: number;
  latestAt: string | null;
}

export type ErrorLogSink = (entry: ErrorLogEntry) => void;

const MAX_ERROR_LOG_ENTRIES = 300;

interface ErrorLogStore {
  entries: ErrorLogEntry[];
  seq: number;
  sinks?: Record<string, ErrorLogSink>;
}

function getErrorLogStore(): ErrorLogStore {
  const g = globalThis as unknown as { __awashErrorLogStore?: ErrorLogStore };
  if (!g.__awashErrorLogStore) {
    g.__awashErrorLogStore = {
      entries: [],
      seq: 1,
      sinks: {},
    };
  }
  if (!g.__awashErrorLogStore.sinks) {
    g.__awashErrorLogStore.sinks = {};
  }
  return g.__awashErrorLogStore;
}

export function registerErrorSink(sink: ErrorLogSink, name = "default"): void {
  const store = getErrorLogStore();
  store.sinks![name] = sink;
}

function truncate(val: string, maxLen: number): string {
  if (val.length <= maxLen) return val;
  return `${val.slice(0, maxLen)}…`;
}

export function formatErrorDetails(err: unknown): {
  message: string;
  stack: string | null;
} {
  if (err instanceof Error) {
    return {
      message: truncate(err.message || err.name || "Unknown error", 1000),
      stack: err.stack ? truncate(err.stack, 4000) : null,
    };
  }
  if (typeof err === "string") {
    return {
      message: truncate(err, 1000),
      stack: null,
    };
  }
  try {
    return {
      message: truncate(JSON.stringify(err) || "Unknown error", 1000),
      stack: null,
    };
  } catch {
    return {
      message: "Unserializable error",
      stack: null,
    };
  }
}

export function recordErrorLog(input: {
  level?: ErrorLogLevel;
  source: string;
  message: string;
  stack?: string | null;
  route?: string | null;
  userId?: string | null;
  userEmail?: string | null;
  meta?: Record<string, unknown> | null;
  timestamp?: string;
}): ErrorLogEntry {
  const store = getErrorLogStore();
  const entry: ErrorLogEntry = {
    id: `err_${Date.now()}_${store.seq++}`,
    timestamp: input.timestamp ?? new Date().toISOString(),
    level: input.level ?? "error",
    source: truncate(input.source || "server", 80),
    message: truncate(input.message || "Unknown error", 1000),
    stack: input.stack ? truncate(input.stack, 4000) : null,
    route: input.route ? truncate(input.route, 240) : null,
    userId: input.userId ? truncate(input.userId, 100) : null,
    userEmail: input.userEmail ? truncate(input.userEmail, 255) : null,
    meta: input.meta ?? null,
  };

  store.entries.unshift(entry);
  if (store.entries.length > MAX_ERROR_LOG_ENTRIES) {
    store.entries.length = MAX_ERROR_LOG_ENTRIES;
  }

  // Structured telemetry output for external log collectors
  try {
    const structured = JSON.stringify({
      event: "awash_system_log",
      id: entry.id,
      at: entry.timestamp,
      level: entry.level,
      source: entry.source,
      route: entry.route,
      userEmail: entry.userEmail,
      message: entry.message,
    });
    if (entry.level === "warn") {
      console.warn(structured);
    } else {
      console.error(structured);
    }
  } catch {
    // ignore logging serialization failure
  }

  try {
    const sinks = store.sinks ? Object.values(store.sinks) : [];
    for (const sink of sinks) {
      try {
        sink(entry);
      } catch {
        // ignore individual sink dispatch failure
      }
    }
  } catch {
    // ignore sink dispatch failures
  }

  if (entry.level === "error") {
    void dispatchErrorWebhook(entry);
  }

  return entry;
}

const WEBHOOK_COOLDOWN_MS = 15_000;
const gWebhook = globalThis as unknown as {
  __awashWebhookSentAt?: Map<string, number>;
};

export function isAllowedWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.startsWith("fe80:") ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.endsWith(".internal") ||
      host.endsWith(".local")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function dispatchErrorWebhook(entry: ErrorLogEntry): Promise<void> {
  const url = process.env.ERROR_WEBHOOK_URL?.trim();
  if (!url || !isAllowedWebhookUrl(url)) return;

  if (!gWebhook.__awashWebhookSentAt) {
    gWebhook.__awashWebhookSentAt = new Map();
  }
  const sig = `${entry.source}:${entry.message.slice(0, 80)}`;
  const now = Date.now();
  const prev = gWebhook.__awashWebhookSentAt.get(sig) ?? 0;
  if (now - prev < WEBHOOK_COOLDOWN_MS) return;

  gWebhook.__awashWebhookSentAt.set(sig, now);
  if (gWebhook.__awashWebhookSentAt.size > 100) {
    const firstKey = gWebhook.__awashWebhookSentAt.keys().next().value;
    if (firstKey) gWebhook.__awashWebhookSentAt.delete(firstKey);
  }

  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 3_000);
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "awash_survey_error",
        id: entry.id,
        at: entry.timestamp,
        level: entry.level,
        source: entry.source,
        route: entry.route,
        message: entry.message,
      }),
      signal: ctl.signal,
    }).finally(() => clearTimeout(timer));
  } catch {
    // Do not recurse into error logging if webhook delivery fails
  }
}

export function getErrorLogs(opts?: {
  level?: ErrorLogLevel | "all";
  q?: string;
  limit?: number;
}): ErrorLogEntry[] {
  const store = getErrorLogStore();
  let items = store.entries;

  if (opts?.level && opts.level !== "all") {
    items = items.filter((e) => e.level === opts.level);
  }

  const query = opts?.q?.trim().toLowerCase();
  if (query) {
    items = items.filter(
      (e) =>
        e.message.toLowerCase().includes(query) ||
        e.source.toLowerCase().includes(query) ||
        (e.route ?? "").toLowerCase().includes(query) ||
        (e.userEmail ?? "").toLowerCase().includes(query) ||
        (e.stack ?? "").toLowerCase().includes(query),
    );
  }

  const limit = Math.max(1, Math.min(300, opts?.limit ?? 150));
  return items.slice(0, limit);
}

export function getErrorLogSummary(): ErrorLogSummary {
  const store = getErrorLogStore();
  let errorCount = 0;
  let warnCount = 0;
  for (const e of store.entries) {
    if (e.level === "warn") warnCount++;
    else errorCount++;
  }
  return {
    total: store.entries.length,
    errorCount,
    warnCount,
    latestAt: store.entries[0]?.timestamp ?? null,
  };
}

export function clearErrorLogs(): number {
  const store = getErrorLogStore();
  const cleared = store.entries.length;
  store.entries = [];
  return cleared;
}

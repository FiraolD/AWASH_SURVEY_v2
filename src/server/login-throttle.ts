// Brute-force protection for the main sign-in (in-memory: resets when the server restarts).
// 5 failed attempts within 10 minutes lock that account (from that address, when known) for 5 minutes.
const MAX_FAILS = 5;
const WINDOW_MS = 10 * 60 * 1000;
const LOCK_MS = 5 * 60 * 1000;

type Rec = { fails: number[]; lockedUntil: number };
const g = globalThis as unknown as { __loginThrottle?: Map<string, Rec> };
const store: Map<string, Rec> = (g.__loginThrottle ??= new Map());

/** Key = username (+ client address when a proxy forwards it; direct LAN access has none). */
export function loginKey(username: string, ip?: string | null): string {
  return `${username.trim().toLowerCase()}|${ip ?? ""}`;
}

export function loginLock(key: string): { locked: boolean; minutes: number } {
  const rec = store.get(key);
  const now = Date.now();
  if (rec && rec.lockedUntil > now) return { locked: true, minutes: Math.max(1, Math.ceil((rec.lockedUntil - now) / 60000)) };
  return { locked: false, minutes: 0 };
}

export function registerLoginFailure(key: string): void {
  const now = Date.now();
  const rec = store.get(key) ?? { fails: [], lockedUntil: 0 };
  rec.fails = rec.fails.filter((t) => now - t < WINDOW_MS);
  rec.fails.push(now);
  if (rec.fails.length >= MAX_FAILS) {
    rec.lockedUntil = now + LOCK_MS;
    rec.fails = [];
  }
  store.set(key, rec);
  if (store.size > 5000) for (const [k, r] of store) if (r.lockedUntil < now && r.fails.length === 0) store.delete(k);
}

export function clearLoginFailures(key: string): void {
  store.delete(key);
}

/** Admin password reset: lift any lock on that account, whatever address it came from. */
export function clearUserLock(username: string): void {
  const prefix = username.trim().toLowerCase() + "|";
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}

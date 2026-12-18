// lib/auth-throttle.ts — client-side backoff for login / signup / password-reset forms.
//
// Supabase Auth enforces its own server-side limits; this adds clear feedback and slows down
// password guessing from one device: after 3 failures the form locks for 30 s, doubling on every
// further failure up to 15 minutes. A success clears the counter.

type Entry = { failures: number; until: number };
const KEY = (action: string) => `auth-throttle:${action}`;
const FREE_ATTEMPTS = 3;
const BASE_MS = 30_000;
const MAX_MS = 15 * 60_000;

function read(action: string): Entry {
  try {
    const raw = localStorage.getItem(KEY(action));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && "failures" in parsed && "until" in parsed) {
      const e = parsed as Entry;
      if (Number.isFinite(e.failures) && Number.isFinite(e.until)) return e;
    }
  } catch {
    // storage unavailable (private mode / quota): no persistence, still works in memory below
  }
  return { failures: 0, until: 0 };
}

function write(action: string, entry: Entry): void {
  try {
    localStorage.setItem(KEY(action), JSON.stringify(entry));
  } catch {
    // ignore
  }
}

/** Seconds the form must still wait (0 = may submit). */
export function authCooldownSeconds(action: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((read(action).until - now) / 1000));
}

export function recordAuthFailure(action: string, now = Date.now()): number {
  const e = read(action);
  const failures = e.failures + 1;
  const lockMs = failures >= FREE_ATTEMPTS ? Math.min(MAX_MS, BASE_MS * 2 ** (failures - FREE_ATTEMPTS)) : 0;
  write(action, { failures, until: lockMs ? now + lockMs : 0 });
  return Math.ceil(lockMs / 1000);
}

export function clearAuthFailures(action: string): void {
  try {
    localStorage.removeItem(KEY(action));
  } catch {
    // ignore
  }
}

export function cooldownMessage(seconds: number, locale = "ar"): string {
  if (locale !== "ar") return `Too many attempts. Try again in ${seconds >= 60 ? `${Math.ceil(seconds / 60)} min` : `${seconds} s`}.`;
  if (seconds >= 60) return `محاولات كثيرة. حاول مرة أخرى بعد ${Math.ceil(seconds / 60)} دقيقة.`;
  return `محاولات كثيرة. حاول مرة أخرى بعد ${seconds} ثانية.`;
}

/** Supabase answers 429 / "rate limit" codes when its own limits trip. */
export function isAuthRateLimitError(error: { status?: number; code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.status === 429 || /rate.?limit|too many/i.test(`${error.code ?? ""} ${error.message ?? ""}`);
}

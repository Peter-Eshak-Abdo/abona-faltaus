// lib/api-guard.ts — small, dependency-free guards shared by API route handlers.
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

/**
 * Per-IP rate limit for a named bucket. Returns a 429 `NextResponse` to return
 * immediately, or `null` when the request may proceed.
 *
 *   const limited = guardRateLimit(request, "chat", 20);
 *   if (limited) return limited;
 */
export function guardRateLimit(
  request: Request,
  bucket: string,
  limit: number,
  windowMs = 60_000,
): NextResponse | null {
  const ip = getClientIp(request);
  const result = checkRateLimit(`${bucket}:${ip}`, { limit, windowMs });
  return result.success ? null : rateLimitResponse(result.resetTime);
}

/**
 * Rate limit on an explicit key (e.g. `chat:user:<uuid>`) instead of the client IP — use it
 * for per-account quotas that must hold even when the caller rotates IPs.
 */
export function guardKeyRateLimit(key: string, limit: number, windowMs = 60_000): NextResponse | null {
  const result = checkRateLimit(key, { limit, windowMs });
  return result.success ? null : rateLimitResponse(result.resetTime);
}

/**
 * Rejects requests whose declared Content-Length exceeds `maxBytes` (413).
 * Chunked uploads without Content-Length are not covered; platform limits apply there.
 */
export function guardBodySize(request: Request, maxBytes: number): NextResponse | null {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }
  return null;
}

/**
 * CSRF guard for cookie-authenticated mutations. Browsers always send `Origin` (and
 * `Sec-Fetch-Site`) on cross-site POST/PUT/DELETE; a request from another site is refused
 * with 403. Requests with neither header (curl, server-to-server) carry no victim cookies
 * from a browser, so they are allowed and fall through to the normal auth checks.
 */
export function guardSameOrigin(request: Request): NextResponse | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "same-site" && site !== "none") {
    return NextResponse.json({ error: "طلب غير مسموح" }, { status: 403 });
  }
  const origin = request.headers.get("origin");
  if (!origin) return null;
  let expected: string;
  try {
    expected = new URL(request.url).host;
  } catch {
    return NextResponse.json({ error: "طلب غير مسموح" }, { status: 403 });
  }
  let actual: string;
  try {
    actual = new URL(origin).host;
  } catch {
    return NextResponse.json({ error: "طلب غير مسموح" }, { status: 403 });
  }
  const host = request.headers.get("host");
  if (actual !== expected && actual !== host) {
    return NextResponse.json({ error: "طلب غير مسموح" }, { status: 403 });
  }
  return null;
}

/** Constant-time string comparison that never throws on length mismatch. */
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) {
    // Still do a comparison to keep timing roughly uniform.
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

/**
 * Verifies `Authorization: Bearer <CRON_SECRET>`.
 * FAILS CLOSED: when CRON_SECRET is unset/empty every request is rejected
 * (the previous `=== \`Bearer ${process.env.CRON_SECRET}\`` accepted the literal
 * header "Bearer undefined" when the variable was missing).
 */
export function verifyCronAuth(request: Request): NextResponse | null {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret || secret.length < 16 || !safeEqual(header, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

/**
 * Accepts only same-site relative paths ("/foo?x=1"). Rejects absolute URLs,
 * protocol-relative ("//evil.com"), backslash tricks ("/\\evil.com") and control chars.
 */
export function safeRedirectPath(next: string | null | undefined, fallback = "/"): string {
  if (!next || typeof next !== "string") return fallback;
  if (next.length > 512) return fallback;
  if (!next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.includes("\\")) return fallback;
   
  if (/[\u0000-\u001f\u007f]/.test(next)) return fallback;
  return next;
}

/** Parse a bounded non-negative integer query param. */
export function parseIntParam(
  value: string | null,
  { min, max, fallback }: { min: number; max: number; fallback: number },
): number {
  if (value === null || value.trim() === "") return fallback;
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

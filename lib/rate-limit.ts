// lib/rate-limit.ts
// Best-effort, in-memory fixed-window rate limiter.
//
// NOTE: on serverless platforms (Vercel) every warm instance has its own Map, so this
// limits abuse *per instance*. It stops casual scripts and accidental loops; for hard
// guarantees put a shared store (Upstash/Redis, Vercel KV or a Supabase RPC) behind
// `checkRateLimit` — the call sites do not need to change.
import { NextResponse } from "next/server";

interface RateLimitRecord {
  count: number;
  resetTime: number;
}

const MAX_TRACKED_KEYS = 5000;
const rateLimitMap = new Map<string, RateLimitRecord>();
let lastSweep = 0;

/** Lazy cleanup (no module-level setInterval, which leaks timers in serverless/test runtimes). */
function sweep(now: number) {
  if (now - lastSweep < 60_000 && rateLimitMap.size < MAX_TRACKED_KEYS) return;
  lastSweep = now;
  for (const [key, record] of rateLimitMap) {
    if (now > record.resetTime) rateLimitMap.delete(key);
  }
  // Hard cap so an attacker rotating keys cannot grow the Map without bound.
  if (rateLimitMap.size >= MAX_TRACKED_KEYS) {
    const overflow = rateLimitMap.size - MAX_TRACKED_KEYS + 1;
    let i = 0;
    for (const key of rateLimitMap.keys()) {
      rateLimitMap.delete(key);
      if (++i >= overflow) break;
    }
  }
}

export interface RateLimitOptions {
  limit?: number; // max requests per window
  windowMs?: number; // window size in ms
}

export function checkRateLimit(
  identifier: string,
  options: RateLimitOptions = {},
): { success: boolean; remaining: number; resetTime: number } {
  const limit = options.limit ?? 10;
  const windowMs = options.windowMs ?? 60 * 1000;
  const now = Date.now();
  sweep(now);

  const record = rateLimitMap.get(identifier);

  if (!record || now > record.resetTime) {
    rateLimitMap.set(identifier, { count: 1, resetTime: now + windowMs });
    return { success: true, remaining: limit - 1, resetTime: now + windowMs };
  }

  if (record.count >= limit) {
    return { success: false, remaining: 0, resetTime: record.resetTime };
  }

  record.count += 1;
  return {
    success: true,
    remaining: limit - record.count,
    resetTime: record.resetTime,
  };
}

/** How many requests are left in the window, without using one. */
export function peekRateLimit(identifier: string, limit: number): number {
  const record = rateLimitMap.get(identifier);
  return !record || Date.now() > record.resetTime ? limit : Math.max(0, limit - record.count);
}

const IP_RE = /^[0-9a-fA-F:.]{3,45}$/;

/**
 * Best-effort client IP. On Vercel `x-forwarded-for` is set by the platform edge; the
 * left-most entry is the client. Anything that does not look like an IP is ignored so
 * arbitrary header junk cannot be used to mint unlimited rate-limit buckets.
 */
export function getClientIp(request: Request): string {
  const candidates = [
    request.headers.get("x-vercel-forwarded-for"),
    request.headers.get("x-forwarded-for")?.split(",")[0],
    request.headers.get("x-real-ip"),
  ];
  for (const c of candidates) {
    const ip = c?.trim();
    if (ip && IP_RE.test(ip)) return ip;
  }
  return "unknown";
}

export function rateLimitResponse(resetTime: number) {
  const retryAfterSec = Math.max(1, Math.ceil((resetTime - Date.now()) / 1000));
  return NextResponse.json(
    {
      error: "تم تجاوز الحد المسموح من الطلبات. يرجى المحاولة بعد قليل.",
      retryAfter: retryAfterSec,
    },
    {
      status: 429,
      headers: { "Retry-After": retryAfterSec.toString() },
    },
  );
}

/** Test helper. */
export function __resetRateLimitsForTests() {
  rateLimitMap.clear();
  lastSweep = 0;
}

/** Regression tests for the Phase-1 production fixes (pure helpers). */
jest.mock("@/lib/supabase", () => ({ supabase: {} }));

import { isPlayableCopy } from "@/lib/audio-cache";
import { fetchJsonOnce, invalidateFetchOnce, HttpError } from "@/lib/dedupe-fetch";
import { guardSameOrigin, guardKeyRateLimit } from "@/lib/api-guard";
import { quizErrorMessage } from "@/lib/supabase-utils";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

describe("isPlayableCopy (hymn audio cache)", () => {
  it("accepts a complete readable 200", () => {
    expect(isPlayableCopy(new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-length": "3" } }))).toBe(true);
  });
  it("rejects partial (206), empty and missing responses — the 416 root cause", () => {
    expect(isPlayableCopy(new Response(new Uint8Array([1]), { status: 206 }))).toBe(false);
    expect(isPlayableCopy(new Response("", { status: 200, headers: { "content-length": "0" } }))).toBe(false);
    expect(isPlayableCopy(undefined)).toBe(false);
  });
  it("rejects opaque no-cors responses", () => {
    const opaque = { type: "opaque", status: 0, headers: new Headers() } as unknown as Response;
    expect(isPlayableCopy(opaque)).toBe(false);
  });
});

describe("fetchJsonOnce", () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
    invalidateFetchOnce();
  });

  it("collapses identical concurrent requests into one", async () => {
    const fetchMock = jest.fn(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
    global.fetch = fetchMock as unknown as typeof fetch;
    const [a, b, c] = await Promise.all([fetchJsonOnce("/api/x"), fetchJsonOnce("/api/x"), fetchJsonOnce("/api/x")]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ ok: 1 });
    expect(b).toBe(a);
    expect(c).toBe(a);
  });

  it("never caches errors", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: 2 }), { status: 200 }));
    global.fetch = fetchMock as unknown as typeof fetch;
    await expect(fetchJsonOnce("/api/y")).rejects.toBeInstanceOf(HttpError);
    await expect(fetchJsonOnce("/api/y")).resolves.toEqual({ ok: 2 });
  });
});

describe("guardSameOrigin (CSRF)", () => {
  const req = (headers: Record<string, string>) => new Request("https://app.example/api/x", { method: "POST", headers });
  it("allows same-origin and header-less (non-browser) requests", () => {
    expect(guardSameOrigin(req({ origin: "https://app.example" }))).toBeNull();
    expect(guardSameOrigin(req({ "sec-fetch-site": "same-origin" }))).toBeNull();
    expect(guardSameOrigin(req({}))).toBeNull();
  });
  it("refuses cross-site browsers", () => {
    expect(guardSameOrigin(req({ origin: "https://evil.example" }))?.status).toBe(403);
    expect(guardSameOrigin(req({ "sec-fetch-site": "cross-site" }))?.status).toBe(403);
    expect(guardSameOrigin(req({ origin: "null" }))?.status).toBe(403);
  });
});

describe("guardKeyRateLimit", () => {
  beforeEach(() => __resetRateLimitsForTests());
  it("limits per key regardless of IP", () => {
    expect(guardKeyRateLimit("k:user", 2)).toBeNull();
    expect(guardKeyRateLimit("k:user", 2)).toBeNull();
    expect(guardKeyRateLimit("k:user", 2)?.status).toBe(429);
    expect(guardKeyRateLimit("k:other", 2)).toBeNull();
  });
});

describe("quizErrorMessage", () => {
  it("maps DB quota errors to Arabic messages", () => {
    expect(quizErrorMessage({ message: "quota_daily" })).toContain("حد اليومي");
    expect(quizErrorMessage({ message: "quota_guest" })).toContain("سجّل الدخول");
    expect(quizErrorMessage({ message: 'column "x" does not exist' })).not.toContain("column");
  });
});

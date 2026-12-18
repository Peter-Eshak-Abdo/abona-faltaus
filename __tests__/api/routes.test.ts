/**
 * Route-handler tests: security regressions + input-validation edge cases.
 * Supabase and external SDKs are mocked; handlers are invoked with real Request objects.
 */
const mockRpc = jest.fn();
const mockFrom = jest.fn();
const mockExchange = jest.fn();
const mockGetUser = jest.fn();

jest.mock("@supabase/supabase-js", () => ({
  createClient: jest.fn(() => ({ rpc: (...a: unknown[]) => mockRpc(...a), from: (...a: unknown[]) => mockFrom(...a) })),
}));

jest.mock("@/lib/supabase/server", () => ({
  createClient: jest.fn(async () => ({
    auth: { exchangeCodeForSession: (...a: unknown[]) => mockExchange(...a), getUser: (...a: unknown[]) => mockGetUser(...a) },
    from: (...a: unknown[]) => mockFrom(...a),
  })),
}));

jest.mock("@/lib/supabase", () => ({ supabase: { from: (...a: unknown[]) => mockFrom(...a) } }));

import { GET as callbackGET } from "@/app/api/callback/route";
import { GET as bibleSearchGET } from "@/app/api/bible/search/route";
import { GET as massGET } from "@/app/api/send-mass-notification/route";
import { GET as dailyVerseGET } from "@/app/api/daily-verse/route";
import { POST as analyticsPOST } from "@/app/api/analytics/track/route";
import { POST as ttsPOST } from "@/app/api/tts/route";
import { GET as adminFeedbackGET } from "@/app/api/admin/feedback/route";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";
import { isAdminUser } from "@/lib/api-helpers";

const ORIGIN = "https://site.example";

beforeEach(() => {
  __resetRateLimitsForTests();
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  delete process.env.CRON_SECRET;
});

describe("GET /api/callback — open redirect", () => {
  beforeEach(() => mockExchange.mockResolvedValue({ error: null }));

  it.each([
    ["//evil.com", "/"],
    ["https://evil.com", "/"],
    ["@evil.com", "/"],
    ["/\\evil.com", "/"],
  ])("ignores hostile next=%s", async (next, expectedPath) => {
    const res = await callbackGET(
      new Request(`${ORIGIN}/api/callback?code=abc&next=${encodeURIComponent(next)}`, {
        headers: { "x-forwarded-host": "evil.com" },
      }),
    );
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.origin).toBe(ORIGIN);
    expect(loc.pathname).toBe(expectedPath);
  });

  it("honours a safe relative next and never uses x-forwarded-host", async () => {
    const res = await callbackGET(
      new Request(`${ORIGIN}/api/callback?code=abc&next=/ar/bible`, {
        headers: { "x-forwarded-host": "evil.com" },
      }),
    );
    expect(res.headers.get("location")).toBe(`${ORIGIN}/ar/bible`);
  });

  it("does not reflect provider error text in the redirect", async () => {
    mockExchange.mockResolvedValue({ error: { message: "<script>alert(1)</script>" } });
    const res = await callbackGET(new Request(`${ORIGIN}/api/callback?code=bad`));
    const loc = res.headers.get("location")!;
    expect(loc).toBe(`${ORIGIN}/auth/signin?error=oauth_failed`);
    expect(loc).not.toContain("script");
  });

  it("redirects to login when no code is supplied", async () => {
    const res = await callbackGET(new Request(`${ORIGIN}/api/callback`));
    expect(res.headers.get("location")).toBe(`${ORIGIN}/auth/signin?error=oauth_failed`);
  });
});

describe("GET /api/bible/search — validation", () => {
  const call = (qs: string) => bibleSearchGET(new Request(`${ORIGIN}/api/bible/search?${qs}`) as never);

  it("returns an empty result for empty / 1-char / whitespace-only queries without hitting the DB", async () => {
    for (const qs of ["", "q=", "q=%20%20", "q=ا", "q=%D9%8E%D9%8F"]) {
      const res = await call(qs);
      expect(res.status).toBe(200);
      expect((await res.json()).verses).toEqual([]);
    }
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("clamps limit/offset and tolerates garbage numbers", async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    await call("q=الله&limit=999999&offset=-5");
    expect(mockRpc).toHaveBeenCalledWith("search_bible_verses", {
      search_query: "الله",
      match_limit: 100,
      match_offset: 0,
    });
    mockRpc.mockClear();
    await call("q=الله&limit=abc&offset=xyz");
    expect(mockRpc).toHaveBeenCalledWith("search_bible_verses", {
      search_query: "الله",
      match_limit: 30,
      match_offset: 0,
    });
  });

  it("caps very long queries", async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    await call(`q=${"ا".repeat(5000)}`);
    expect(mockRpc.mock.calls[0][1].search_query.length).toBe(100);
  });

  it("escapes LIKE wildcards in the fallback path (RPC missing)", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "function not found" } });
    const ilike = jest.fn().mockReturnValue({
      order: () => ({ range: () => Promise.resolve({ data: [{ id: 1 }], error: null }) }),
    });
    mockFrom.mockReturnValue({ select: () => ({ ilike }) });
    const res = await call(`q=${encodeURIComponent("100%_ab")}`);
    expect(res.status).toBe(200);
    expect(ilike).toHaveBeenCalledWith("plain_text", "%100\\%\\_ab%");
  });

  it("returns a generic 500 (no internals) when both paths fail", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    mockFrom.mockReturnValue({
      select: () => ({
        ilike: () => ({ order: () => ({ range: () => Promise.resolve({ data: null, error: { message: "SQL secret" } }) }) }),
      }),
    });
    const res = await call("q=الله");
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("SQL secret");
  });

  it("rate limits abusive clients", async () => {
    let last = 200;
    for (let i = 0; i < 70; i++) {
      const res = await bibleSearchGET(
        new Request(`${ORIGIN}/api/bible/search?q=`, { headers: { "x-forwarded-for": "7.7.7.7" } }) as never,
      );
      last = res.status;
    }
    expect(last).toBe(429);
  });
});

describe("cron endpoints — authorization", () => {
  it("send-mass-notification rejects 'Bearer undefined' when CRON_SECRET is unset", async () => {
    const res = await massGET(new Request(`${ORIGIN}/api/send-mass-notification`, { headers: { authorization: "Bearer undefined" } }));
    expect(res.status).toBe(401);
  });

  it("daily-verse rejects unauthenticated callers", async () => {
    process.env.CRON_SECRET = "a-very-long-cron-secret-123";
    const res = await dailyVerseGET(new Request(`${ORIGIN}/api/daily-verse`));
    expect(res.status).toBe(401);
    expect(mockFrom).not.toHaveBeenCalled();
  });
});

describe("POST /api/analytics/track — validation", () => {
  const post = (body: unknown, raw = false) =>
    analyticsPOST(
      new Request(`${ORIGIN}/api/analytics/track`, {
        method: "POST",
        body: raw ? (body as string) : JSON.stringify(body),
      }) as never,
    );

  it("rejects malformed JSON, missing and oversized/odd contentType", async () => {
    expect((await post("{not json", true)).status).toBe(400);
    expect((await post({})).status).toBe(400);
    expect((await post({ contentType: "x".repeat(500) })).status).toBe(400);
    expect((await post({ contentType: "<script>" })).status).toBe(400);
  });

  it("never trusts a client-supplied userId", async () => {
    const insert = jest.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValue({ insert });
    const res = await post({ contentType: "article", contentId: "5", userId: "victim-id" });
    expect(res.status).toBe(200);
    expect(insert).toHaveBeenCalledWith({ content_type: "article", content_id: "5", user_id: null });
  });
});

describe("POST /api/tts — abuse protection", () => {
  it("rate limits the unauthenticated TTS endpoint", async () => {
    let status = 0;
    // 30/min: one "Listen" is fetched in ~450-character chunks, so a chapter is several requests.
    for (let i = 0; i < 35; i++) {
      const res = await ttsPOST(
        new Request(`${ORIGIN}/api/tts`, {
          method: "POST",
          headers: { "x-forwarded-for": "8.8.8.8" },
          body: JSON.stringify({}),
        }) as never,
      );
      status = res.status;
    }
    expect(status).toBe(429);
  });

  it("rejects oversized bodies with 413", async () => {
    const res = await ttsPOST(
      new Request(`${ORIGIN}/api/tts`, {
        method: "POST",
        headers: { "content-length": String(10 * 1024 * 1024) },
        body: "{}",
      }) as never,
    );
    expect(res.status).toBe(413);
  });
});

describe("admin authorization", () => {
  const OLD = process.env.NEXT_PUBLIC_GMAIL;
  afterEach(() => {
    if (OLD === undefined) delete process.env.NEXT_PUBLIC_GMAIL;
    else process.env.NEXT_PUBLIC_GMAIL = OLD;
  });

  it("isAdminUser requires a confirmed e-mail that matches (case-insensitive)", () => {
    process.env.NEXT_PUBLIC_GMAIL = "Admin@Example.com";
    expect(isAdminUser({ email: "admin@example.com", email_confirmed_at: "2026-01-01" })).toBe(true);
    expect(isAdminUser({ email: "admin@example.com", email_confirmed_at: null })).toBe(false);
    expect(isAdminUser({ email: "other@example.com", email_confirmed_at: "2026-01-01" })).toBe(false);
    expect(isAdminUser(null)).toBe(false);
  });

  it("isAdminUser fails closed when the env var is missing", () => {
    delete process.env.NEXT_PUBLIC_GMAIL;
    expect(isAdminUser({ email: "undefined", email_confirmed_at: "x" })).toBe(false);
    expect(isAdminUser({ email: "", email_confirmed_at: "x" })).toBe(false);
  });

  it("GET /api/admin/feedback returns 401/403 for anonymous and non-admin users", async () => {
    process.env.NEXT_PUBLIC_GMAIL = "admin@example.com";
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await adminFeedbackGET()).status).toBe(403);
    mockGetUser.mockResolvedValueOnce({ data: { user: { email: "x@y.com", email_confirmed_at: "t" } } });
    expect((await adminFeedbackGET()).status).toBe(403);
    expect(mockFrom).not.toHaveBeenCalled();
  });
});

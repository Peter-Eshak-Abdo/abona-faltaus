import {
  guardBodySize,
  guardRateLimit,
  parseIntParam,
  safeEqual,
  safeRedirectPath,
  verifyCronAuth,
  UUID_RE,
} from "@/lib/api-guard";
import { __resetRateLimitsForTests, getClientIp } from "@/lib/rate-limit";

const req = (headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/x", { method: "POST", headers });

describe("verifyCronAuth", () => {
  const original = process.env.CRON_SECRET;
  afterEach(() => {
    if (original === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = original;
  });

  it("FAILS CLOSED when CRON_SECRET is unset (regression: 'Bearer undefined')", () => {
    delete process.env.CRON_SECRET;
    const res = verifyCronAuth(req({ authorization: "Bearer undefined" }));
    expect(res?.status).toBe(401);
  });

  it("rejects an empty or too-short secret", () => {
    process.env.CRON_SECRET = "short";
    expect(verifyCronAuth(req({ authorization: "Bearer short" }))?.status).toBe(401);
  });

  it("rejects missing and wrong tokens", () => {
    process.env.CRON_SECRET = "a-very-long-cron-secret-123";
    expect(verifyCronAuth(req())?.status).toBe(401);
    expect(verifyCronAuth(req({ authorization: "Bearer nope" }))?.status).toBe(401);
    expect(verifyCronAuth(req({ authorization: "a-very-long-cron-secret-123" }))?.status).toBe(401);
  });

  it("accepts the right bearer token", () => {
    process.env.CRON_SECRET = "a-very-long-cron-secret-123";
    expect(verifyCronAuth(req({ authorization: "Bearer a-very-long-cron-secret-123" }))).toBeNull();
  });
});

describe("safeEqual", () => {
  it("compares without throwing on different lengths", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });
});

describe("safeRedirectPath", () => {
  it.each([
    ["/bible", "/bible"],
    ["/ar/bible?x=1#y", "/ar/bible?x=1#y"],
    [null, "/"],
    [undefined, "/"],
    ["", "/"],
    ["https://evil.com", "/"],
    ["//evil.com", "/"],
    ["//evil.com/path", "/"],
    ["/\\evil.com", "/"],
    ["@evil.com", "/"],
    ["javascript:alert(1)", "/"],
    ["/ok\r\nSet-Cookie: x=1", "/"],
    ["/" + "a".repeat(600), "/"],
  ])("safeRedirectPath(%j) -> %j", (input, expected) => {
    expect(safeRedirectPath(input as string | null | undefined)).toBe(expected);
  });

  it("honours a custom fallback", () => {
    expect(safeRedirectPath("//x.com", "/home")).toBe("/home");
  });
});

describe("parseIntParam", () => {
  const opts = { min: 1, max: 100, fallback: 30 };
  it("uses fallback for null/empty/NaN", () => {
    expect(parseIntParam(null, opts)).toBe(30);
    expect(parseIntParam("", opts)).toBe(30);
    expect(parseIntParam("abc", opts)).toBe(30);
  });
  it("clamps to [min, max] (pagination boundaries)", () => {
    expect(parseIntParam("0", opts)).toBe(1);
    expect(parseIntParam("-5", opts)).toBe(1);
    expect(parseIntParam("9999999", opts)).toBe(100);
    expect(parseIntParam("50", opts)).toBe(50);
  });
});

describe("guardRateLimit / getClientIp", () => {
  beforeEach(() => __resetRateLimitsForTests());

  it("blocks after the limit and is per-bucket / per-IP", () => {
    const a = req({ "x-forwarded-for": "1.2.3.4" });
    const b = req({ "x-forwarded-for": "5.6.7.8" });
    expect(guardRateLimit(a, "t", 2)).toBeNull();
    expect(guardRateLimit(a, "t", 2)).toBeNull();
    const blocked = guardRateLimit(a, "t", 2);
    expect(blocked?.status).toBe(429);
    expect(blocked?.headers.get("Retry-After")).toBeTruthy();
    expect(guardRateLimit(b, "t", 2)).toBeNull(); // other IP unaffected
    expect(guardRateLimit(a, "other", 2)).toBeNull(); // other bucket unaffected
  });

  it("ignores junk in x-forwarded-for instead of minting new buckets", () => {
    expect(getClientIp(req({ "x-forwarded-for": "<script>" }))).toBe("unknown");
    expect(getClientIp(req({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
    expect(getClientIp(req({ "x-forwarded-for": "2001:db8::1" }))).toBe("2001:db8::1");
  });
});

describe("guardBodySize", () => {
  it("returns 413 when Content-Length is over the cap", () => {
    expect(guardBodySize(req({ "content-length": "5000" }), 1000)?.status).toBe(413);
    expect(guardBodySize(req({ "content-length": "500" }), 1000)).toBeNull();
    expect(guardBodySize(req(), 1000)).toBeNull();
  });
});

describe("UUID_RE", () => {
  it("accepts UUIDs and rejects filter-injection payloads", () => {
    expect(UUID_RE.test("123e4567-e89b-12d3-a456-426614174000")).toBe(true);
    expect(UUID_RE.test("1,user_id.neq.0")).toBe(false);
    expect(UUID_RE.test("")).toBe(false);
  });
});

/**
 * The home page's "last update" widget called api.github.com from every browser; GitHub's anonymous
 * limit (60/h per IP) made it fail with 403s for users behind a shared IP. It now goes through a cached,
 * rate-limited server route that never fails the page.
 */
import fs from "node:fs";
import path from "node:path";
import { GET } from "@/app/api/github/latest-commit/route";
import { countFromLinkHeader } from "@/lib/github-commit";
import { __resetRateLimitsForTests } from "@/lib/rate-limit";

const req = () => new Request("https://site.example/api/github/latest-commit", { headers: { "x-forwarded-for": "203.0.113.9" } });
const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
  __resetRateLimitsForTests();
});

describe("GET /api/github/latest-commit", () => {
  it("returns the latest non-dependabot commit and the total count, CDN-cached", async () => {
    global.fetch = jest.fn(async (url: string | URL | Request) =>
      String(url).includes("per_page=1")
        ? new Response("[]", { headers: { link: '<https://api.github.com/x?sha=main&per_page=1&page=2>; rel="next", <https://api.github.com/x?sha=main&per_page=1&page=873>; rel="last"' } })
        : Response.json([
            { commit: { author: { name: "dependabot[bot]" }, committer: { date: "2026-12-14T10:00:00Z" }, message: "bump" } },
            { commit: { author: { name: "Peter" }, committer: { date: "2026-12-13T09:00:00Z" }, message: "feat: x\n\nbody" } },
          ]),
    ) as typeof fetch;
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ available: true, date: "2026-12-13T09:00:00Z", message: "feat: x", count: 873 });
    expect(res.headers.get("cache-control")).toMatch(/s-maxage=600/);
  });

  it("degrades to 200 { available: false } when GitHub refuses (no error reaches the browser)", async () => {
    global.fetch = jest.fn(async () => new Response("rate limited", { status: 403 })) as typeof fetch;
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ available: false });
  });

  it("degrades when GitHub is unreachable", async () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    const res = await GET(req());
    expect(await res.json()).toEqual({ available: false });
  });

  it("is rate limited per IP", async () => {
    global.fetch = jest.fn(async () => new Response("x", { status: 500 })) as typeof fetch;
    let last = 200;
    for (let i = 0; i < 31; i++) last = (await GET(req())).status;
    expect(last).toBe(429);
  });

  it("parses the commit count from GitHub's Link header", () => {
    expect(countFromLinkHeader('<https://a/x?per_page=1&page=42>; rel="last"')).toBe(42);
    expect(countFromLinkHeader(null)).toBeNull();
    expect(countFromLinkHeader('<https://a/x?page=2>; rel="next"')).toBeNull();
  });

  it("no client code calls api.github.com directly", () => {
    const client = fs.readFileSync(path.join(__dirname, "..", "..", "components", "info", "LastUpdate.tsx"), "utf8");
    expect(client).not.toContain("api.github.com");
    expect(client).toContain("/api/github/latest-commit");
  });
});

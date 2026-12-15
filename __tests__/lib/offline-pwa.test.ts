/**
 * Offline PWA regressions (see scripts/e2e-offline-core.mjs for the browser proof).
 *
 * 1. A page reached through a redirect (next-intl sends a non-Arabic browser from /x to /en/x) was cached
 *    with `redirected: true`; a service worker may not answer a navigation with such a response, so the
 *    page failed offline with ERR_FAILED. The navigation rule's plugin must store and serve clean copies.
 * 2. The worker precaches the core pages and the Bible's first books on install, so they work offline
 *    after a single visit (the Bible used to render an empty page offline).
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(__dirname, "..", "..");
const config = fs.readFileSync(path.join(ROOT, "next.config.js"), "utf8");
const worker = fs.readFileSync(path.join(ROOT, "worker", "index.ts"), "utf8");

type CleanPlugin = {
  cacheWillUpdate: (p: { response: Response | null }) => Promise<Response | null>;
  cachedResponseWillBeUsed: (p: { cachedResponse: Response | undefined }) => Promise<Response | undefined>;
};

/** The plugin object exactly as written in next.config.js (it is serialized into sw.js the same way). */
function navigationPlugin(): CleanPlugin {
  const start = config.indexOf('cacheName: "pages-cache"');
  expect(start).toBeGreaterThan(-1);
  const from = config.indexOf("plugins: [", start);
  const end = config.indexOf("],", from);
  expect(from).toBeGreaterThan(start);
  const source = config.slice(from + "plugins: [".length, end).trim().replace(/,\s*$/, "");
  return new Function(`return (${source});`)() as CleanPlugin;
}

/** A Response with redirected = true, as fetch returns after following a 307. */
function redirectedResponse(body: string): Response {
  const res = new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8", vary: "rsc" } });
  Object.defineProperty(res, "redirected", { value: true });
  return res;
}

describe("offline navigation cache", () => {
  it("stores a clean copy of a redirected page", async () => {
    const stored = await navigationPlugin().cacheWillUpdate({ response: redirectedResponse("<h1>Prayers</h1>") });
    expect(stored).not.toBeNull();
    expect(stored!.redirected).toBe(false);
    expect(stored!.status).toBe(200);
    expect(stored!.headers.get("content-type")).toContain("text/html");
    expect(await stored!.text()).toBe("<h1>Prayers</h1>");
  });

  it("repairs a redirected page already in the cache before serving it", async () => {
    const served = await navigationPlugin().cachedResponseWillBeUsed({ cachedResponse: redirectedResponse("<h1>x</h1>") });
    expect(served!.redirected).toBe(false);
    expect(await served!.text()).toBe("<h1>x</h1>");
  });

  it("passes ordinary responses and misses through untouched", async () => {
    const plugin = navigationPlugin();
    const plain = new Response("ok");
    expect(await plugin.cacheWillUpdate({ response: plain })).toBe(plain);
    expect(await plugin.cachedResponseWillBeUsed({ cachedResponse: undefined })).toBeUndefined();
  });

  it("caches the Orthodox Knight stage questions for offline play (answers stay server-side)", () => {
    expect(config).toMatch(/exam\\\/individual\\\/questions\\\?\(\?:stage\|counts\)=/);
    expect(config).not.toMatch(/exam\\\/individual\\\/verify[^\n]*StaleWhileRevalidate/);
  });
});

describe("install-time precache", () => {
  const list = /const CORE_PAGES = \[([\s\S]*?)\];/.exec(worker)?.[1] ?? "";
  const pages = [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]);

  it("covers the core offline routes", () => {
    for (const route of ["/", "/prayers", "/agpeya", "/bible", "/liturgies", "/tasbeha", "/readings", "/synaxarium", "/al7an", "/exam/individual-questions"]) {
      expect(pages).toContain(route);
    }
  });

  it("only lists routes that exist", () => {
    for (const route of pages.filter((p) => p !== "/")) {
      const dir = path.join(ROOT, "app", "[locale]", ...route.split("/").filter(Boolean));
      expect(fs.existsSync(path.join(dir, "page.tsx"))).toBe(true);
    }
  });

  it("stores pages under their final URL with the redirect flag cleared", () => {
    expect(worker).toMatch(/const key = res\.url \|\| path;/);
    expect(worker).toMatch(/res\.redirected\s*\?\s*new Response\(/);
  });

  it("keeps the Bible index and first books, at the URLs the reader requests", () => {
    const utils = fs.readFileSync(path.join(ROOT, "lib", "bible-utils.ts"), "utf8");
    expect(utils).toContain("`/bible-json/chunks/${lang}/index.json`");
    expect(utils).toContain("`/bible-json/chunks/${lang}/${entry.file}.json?v=${entry.v}`");
    expect(worker).toContain('"/bible-json/chunks/ar/index.json"');
    expect(worker).toContain("`/bible-json/chunks/ar/${b.file}.json?v=${b.v}`");
    expect(worker).toMatch(/caches\.open\("bible-chunks"\)/);
    expect(config).toMatch(/cacheName: "bible-chunks"/);
    expect(config).toMatch(/cacheName: "static-json-cache"/);
  });
});

describe("/bible never renders an empty page", () => {
  it("shows a retry card when no data could be loaded", () => {
    const page = fs.readFileSync(path.join(ROOT, "app", "[locale]", "bible", "page.tsx"), "utf8");
    expect(page).not.toMatch(/if \(!bibleData\.length\) return null;/);
    expect(page).toMatch(/role="alert"/);
    expect(page).toContain('tx("tryAgain")');
  });
});

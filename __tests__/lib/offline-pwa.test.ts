/**
 * Offline PWA wiring (behaviour: offline-pages.test.ts; browser proof: scripts/e2e-offline-download.mjs).
 *
 * 1. Navigations are answered by our own worker code only: next-pwa's start-url rule kept a second, never filled copy
 *    of "/", so the installed app opened on the offline page.
 * 2. The worker precaches the core pages and the Bible's first books on install, so they work offline
 *    after a single visit (the Bible used to render an empty page offline).
 */
import fs from "node:fs";
import path from "node:path";
import { CORE_PAGES, PAGE_ALIASES } from "@/lib/offline/pages";

const ROOT = path.join(__dirname, "..", "..");
const config = fs.readFileSync(path.join(ROOT, "next.config.js"), "utf8");
const worker = fs.readFileSync(path.join(ROOT, "worker", "index.ts"), "utf8");

describe("navigations", () => {
  it("have one owner: no start-url rule, no other navigation rule", () => {
    expect(config).toMatch(/cacheStartUrl: false/);
    expect(config).not.toMatch(/mode === "navigate"/);
    expect(worker).toMatch(/event\.stopImmediatePropagation\(\);/);
  });

  it("lead the sections' other names to them online as well as offline", () => {
    for (const [from, to] of Object.entries(PAGE_ALIASES)) expect(config).toContain(`["${from.slice(1)}", "${to.slice(1)}"]`);
  });

  it("caches the Orthodox Knight stage questions for offline play (answers stay server-side)", () => {
    expect(config).toMatch(/exam\\\/individual\\\/questions\\\?\(\?:stage\|counts\)=/);
    expect(config).not.toMatch(/exam\\\/individual\\\/verify[^\n]*StaleWhileRevalidate/);
  });
});

describe("install-time precache", () => {
  const pages: readonly string[] = CORE_PAGES;

  it("covers the core offline routes", () => {
    for (const route of ["/", "/prayers", "/agpeya", "/bible", "/liturgies", "/tasbeha", "/readings", "/synaxarium", "/al7an", "/settings", "/exam/individual-questions"]) {
      expect(pages).toContain(route);
    }
  });

  it("only lists routes that exist", () => {
    for (const route of pages.filter((p) => p !== "/")) {
      const dir = path.join(ROOT, "app", "[locale]", ...route.split("/").filter(Boolean));
      expect(fs.existsSync(path.join(dir, "page.tsx"))).toBe(true);
    }
  });

  it("keeps the Bible index and first books, at the URLs the reader requests", () => {
    const utils = fs.readFileSync(path.join(ROOT, "lib", "bible-utils.ts"), "utf8");
    expect(utils).toContain("`/bible-json/chunks/${lang}/index.json`");
    expect(utils).toContain("`/bible-json/chunks/${lang}/${entry.file}.json?v=${entry.v}`");
    expect(worker).toContain("`/bible-json/chunks/${lang}/index.json`");
    expect(worker).toContain("`/bible-json/chunks/${lang}/${b.file}.json?v=${b.v}`");
    expect(worker).toMatch(/caches\.open\("bible-chunks"\)/);
    expect(config).toMatch(/cacheName: "bible-chunks"/);
    expect(config).toMatch(/cacheName: "static-json-cache"/);
  });
});

describe("/bible never renders an empty page", () => {
  it("shows a retry card when no data could be loaded", () => {
    const page = fs.readFileSync(path.join(ROOT, "app", "[locale]", "bible", "page.tsx"), "utf8");
    expect(page).not.toMatch(/if \(!bibleData\.length\) return null;/);
    expect(page).toMatch(/<ErrorState[^>]*onRetry=/);
  });
});

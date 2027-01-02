// scripts/e2e-offline-core.mjs — every core route works offline after ONE online visit to "/" (production build).
// (scripts/e2e-offline.mjs covers the deeper Mass / Tasbeha / Katameros offline flow.)
//
//   BASE_URL=http://localhost:3100 node scripts/e2e-offline-core.mjs
//
// 1. Online: open "/" once and wait until the service worker controls the page (the worker precaches
//    the core routes on install — nothing else is visited first, like a real first visit).
// 2. Offline (context.setOffline): for every core route
//      a. hard navigation (address bar / reload) and
//      b. client-side navigation from "/" (Next <Link>, i.e. the `_rsc` request path)
//    must render real content: an <h1>, text, no white screen, no uncaught error.
// Writes a JSON report (E2E_OUT, default ./e2e-offline-report.json) and exits 1 on any failure.
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE_URL = process.env.BASE_URL || "http://localhost:3100";
const OUT = process.env.E2E_OUT || "e2e-offline-core-report.json";
// E2E_LOCALE=en-US checks an English browser (pages live under /en, reached through a redirect).
const LOCALE = process.env.E2E_LOCALE || "ar-EG";
const PREFIX = LOCALE.startsWith("ar") ? "" : `/${LOCALE.slice(0, 2)}`;
const CORE = (process.env.E2E_ROUTES || "/,/prayers,/agpeya,/bible,/liturgies,/tasbeha,/readings,/synaxarium,/al7an,/exam/individual-questions,/calendar,/daily-verse,/studio,/preparation,/class-coordinator")
  .split(",")
  .map((r) => r.trim())
  .filter(Boolean)
  .map((r) => (PREFIX ? (r === "/" ? PREFIX : PREFIX + r) : r));
const CHROME = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => p && fs.existsSync(p));

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
setTimeout(() => { console.error("offline E2E: global timeout (5 min)"); process.exit(2); }, 5 * 60 * 1000).unref();
const context = await browser.newContext({ viewport: { width: 412, height: 915 }, serviceWorkers: "allow", locale: LOCALE });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

// Pages whose content is loaded on the client must show that content, not just their shell
// (the /bible "white screen" had a valid shell and an empty reader).
const CONTENT = { "/bible": '[id^="verse-"]' };

async function inspect(label) {
  await page.waitForTimeout(1500);
  const base = page.url().replace(/^https?:\/\/[^/]+/, "").replace(/^\/(en|cop)(?=\/|$)/, "") || "/";
  const selector = CONTENT[base.split("?")[0]];
  if (selector) await page.locator(selector).first().waitFor({ timeout: 15000 }).catch(() => {});
  return page.evaluate(([label, selector]) => {
    const h1 = document.querySelector("h1")?.textContent?.trim() || "";
    const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim();
    const offlineFallback = /غير متصل بالإنترنت/.test(h1);
    const content = selector ? document.querySelectorAll(selector).length : null;
    return { label, url: location.pathname, h1: h1.slice(0, 80), textLength: text.length, offlineFallback, content };
  }, [label, selector]);
}
const hasContent = (r) => r.content === null || r.content > 0;

const results = [];
try {
  await page.goto(BASE_URL + "/", { waitUntil: "load" }); // first visit, like a real user (English → /en)
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await Promise.race([
        new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true })),
        new Promise((r) => setTimeout(r, 15000)),
      ]);
    }
    // Wait for the install-time precache of the core pages to finish.
    for (let i = 0; i < 60; i++) {
      const keys = await caches.keys();
      const pages = keys.includes("pages-cache") ? await (await caches.open("pages-cache")).keys() : [];
      if (pages.length >= 14 && reg.active) return;
      await new Promise((r) => setTimeout(r, 500));
    }
  });
  const cached = await page.evaluate(async () => (await (await caches.open("pages-cache")).keys()).map((r) => new URL(r.url).pathname));
  console.log("pages precached:", cached.join(" "));

  await context.setOffline(true);

  for (const route of CORE) {
    errors.length = 0;
    let status = "ok";
    try {
      await page.goto(BASE_URL + route, { waitUntil: "load", timeout: 20000 });
    } catch (e) {
      status = `goto failed: ${e.message.split("\n")[0]}`;
    }
    const hard = await inspect("hard");
    hard.ok = status === "ok" && !!hard.h1 && hard.textLength > 80 && !hard.offlineFallback && hasContent(hard) && errors.length === 0;
    results.push({ route, ...hard, status, errors: [...errors] });
  }

  for (const route of CORE.filter((r) => r !== (PREFIX || "/"))) {
    errors.length = 0;
    await page.goto(BASE_URL + (PREFIX || "/"), { waitUntil: "load" }).catch(() => {});
    await page.waitForTimeout(800);
    // Client-side navigation through the Next router (what a <Link> click does).
    const navigated = await page
      .evaluate(async (route) => {
        const a = document.createElement("a");
        a.href = route;
        a.textContent = "go";
        document.body.appendChild(a);
        const nextRouter = window.next?.router;
        if (nextRouter) nextRouter.push(route);
        else a.click();
        return true;
      }, route)
      .catch(() => false);
    await page.waitForURL((u) => u.pathname === route || u.pathname.endsWith(route), { timeout: 15000 }).catch(() => {});
    const soft = await inspect("client-nav");
    soft.ok = navigated && soft.url.endsWith(route === "/" ? "/" : route) && !!soft.h1 && soft.textLength > 80 && !soft.offlineFallback && hasContent(soft) && errors.length === 0;
    results.push({ route, ...soft, errors: [...errors] });
  }
} finally {
  await browser.close();
}

fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.label.padEnd(10)} ${r.route.padEnd(28)} h1="${r.h1}" text=${r.textLength}${r.content !== null ? ` content=${r.content}` : ""}${r.offlineFallback ? " [offline fallback]" : ""}${r.errors?.length ? " errors=" + r.errors.join(" | ") : ""}${r.status && r.status !== "ok" ? " " + r.status : ""}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} offline checks passed`);
process.exit(failed ? 1 : 0);

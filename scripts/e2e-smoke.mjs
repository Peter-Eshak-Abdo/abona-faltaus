// scripts/e2e-smoke.mjs — strict headless-browser sweep of every route, desktop + mobile.
//
//   npm run build && npx next start -p 3100 &
//   BASE_URL=http://localhost:3100 node scripts/e2e-smoke.mjs
//
// Uses playwright-core + a locally installed Chrome/Edge (no browser download needed).
// A page-load FAILS on any of:
//   * console.error OR console.warn (from first-party code), uncaught errors, unhandled rejections
//   * hydration warnings, CSP violations (securitypolicyviolation)
//   * same-origin responses >= 400 (pages AND /api), same-origin network failures
//   * media (<audio>/<video>/<source>) whose same-origin file is missing
//   * HTTP status >= 400 (except the deliberate 404 probe), horizontal overflow, wrong dir
//   * no <h1>, or a <title> shared with another route of the same locale
// Plus scripted flows (Bible reader + search, Mass/Tasbeha reader, solo quiz answer, quiz join with
// a bogus id, 404) and a guarded "safe click" sweep that opens every menu/modal/tab on the page.
// Env: E2E_ROUTES=/bible,/about (subset)  E2E_VIEWPORTS=desktop  E2E_NO_CLICKS=1  E2E_OUT=file.json
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));

const ALL_ROUTES = [
  "/", "/en", "/cop",
  "/3zat", "/about", "/accessibility", "/admin", "/agpeya", "/al7an", "/articles",
  "/auth/forgot-password", "/auth/login", "/auth/profile", "/auth/reset-password",
  "/auth/signin", "/auth/signup", "/bible", "/bible/day", "/bible/favorites",
  "/calendar", "/chat", "/class-coordinator", "/exam", "/exam/exam-settings",
  "/exam/exam-settings/exam-groups", "/exam/individual-questions",
  "/exam/individual-questions/exam-individual?level=1&count=3", "/exam/quiz/dashboard", "/exam/quiz/test",
  "/forms", "/icon-generator", "/liturgies", "/preparation", "/readings",
  "/saraha", "/settings", "/slides", "/synaxarium", "/tasbeha", "/tranim",
  "/privacy", "/terms", "/review", "/prayers", "/admin/reviews",
  "/community", "/community/guidelines", "/admin/community", "/daily-verse", "/en/community", "/en/daily-verse",
  "/servants/library", "/design-concepts", "/design-concepts/1", "/design-concepts/2", "/design-concepts/3", "/admin/feedback", "/admin/hymns", "/en/agpeya", "/en/al7an", "/en/servants/library", "/en/design-concepts/2",
  "/customize", "/studio", "/preparation/view", "/en/customize", "/en/studio", "/en/forms", "/en/saraha", "/en/class-coordinator", "/en/preparation",
  "/~offline", "/en/bible", "/en/about", "/cop/bible",
  // dynamic routes with bogus params -> must degrade gracefully (no crash)
  "/bible/day/NOPE", "/forms/not-a-uuid", "/saraha/does-not-exist",
  "/exam/quiz/quiz/00000000-0000-0000-0000-000000000000/join",
  // 404
  "/this-route-does-not-exist",
];
// The developers' test page does not exist on the live site.
const ROUTES = process.env.E2E_ROUTES ? process.env.E2E_ROUTES.split(",") : ALL_ROUTES.filter((r) => r !== "/exam/quiz/test" || /localhost|127\.0\.0\.1/.test(BASE));
const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844, isMobile: true, hasTouch: true },
].filter((v) => !process.env.E2E_VIEWPORTS || process.env.E2E_VIEWPORTS.split(",").includes(v.name));

// Routes that deliberately request things that don't exist: the app's own 404/406 lookups are expected.
const PROBE = /this-route-does-not-exist|not-a-uuid|does-not-exist|\/bible\/day\/NOPE|0000-000000000000/;
// Third-party SDKs that cannot work on localhost (no domain registration / no network). Matched against
// the URL of the script that logged or the request that failed — never against first-party code.
const THIRD_PARTY = /onesignal\.com|googletagmanager|google-analytics|\/_vercel\/(insights|speed-insights)|va\.vercel-scripts/i;
// Never clicked by the sweep: destructive, auth, outbound or "send" actions.
const UNSAFE_LABEL =
  /حذف|delete|remove|خروج|logout|sign ?out|إرسال|ارسال|send|submit|نشر|publish|مسح|clear|reset|إعادة تعيين|تسجيل|دخول|login|signin|sign in|google|دفع|pay|طباعة|print|تحميل|download|مشاركة|share|install|تثبيت|إشعار|notif/i;

const results = [];
const titlesByLocale = new Map();
const browser = await chromium.launch({ executablePath, headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });

function sameOrigin(u) {
  return u.startsWith(BASE);
}

async function flowBible(page, note) {
  await page.waitForFunction(() => (document.querySelector("#reading-canvas")?.textContent || "").length > 300, null, { timeout: 20000 });
  note("bible: chapter rendered");
  await page.getByRole("button", { name: "بحث", exact: true }).first().click();
  const modal = page.getByRole("dialog");
  // The full Bible is fetched (per-book chunks) only once search opens; wait until it is ready.
  await page.waitForFunction(() => !document.body.innerText.includes("جاري تجهيز البحث"), null, { timeout: 60000 });
  const input = page.locator('input[placeholder*="محبة"]');
  await input.fill("محبة"); // plain (no tashkeel) query must match vocalized verses
  await input.press("Enter");
  // Each hit renders "<book> <chapter> : <verse>"; expect plenty of them.
  await page.waitForFunction(
    () => ((document.querySelector("[role=dialog]")?.textContent || "").match(/\d+ : \d+/g) || []).length >= 20,
    null,
    { timeout: 20000 },
  );
  const hits = ((await modal.textContent()) || "").match(/\d+ : \d+/g)?.length ?? 0;
  note(`bible: Arabic search returned ${hits} results`);
  await page.keyboard.press("Escape");
}

async function flowLiturgyReader(page, note) {
  // Today's book is composed client-side from /liturgy-data; its first part renders with role cues.
  const firstSection = page.locator("#lr-main section[data-section]").first();
  await firstSection.waitFor({ timeout: 30000 });
  const parts = page.locator("#lr-parts button");
  const count = await parts.count();
  if (count < 2) throw new Error(`only ${count} parts in today's book`);
  await parts.nth(1).click();
  await page.waitForFunction(() => document.querySelectorAll("#lr-parts button")[1]?.getAttribute("aria-current") === "step", null, { timeout: 15000 });
  await page.locator("#lr-main section[data-section]").first().waitFor({ timeout: 20000 });
  const roles = await page.$$eval("#lr-main section[data-role]", (els) => [...new Set(els.map((e) => e.getAttribute("data-role")))]);
  const coptic = await page.$$eval('#lr-main [lang="cop"]', (els) => els.map((e) => e.textContent || ""));
  const legacy = coptic.filter((t) => /[A-Za-z]{3}/.test(t));
  if (legacy.length) throw new Error(`legacy (non-Unicode) Coptic: ${legacy[0].slice(0, 40)}`);
  // Flip mode: opens full screen, turns with the keyboard, closes with Escape.
  await page.locator("nav[aria-label='التنقل داخل الصلاة'] button", { hasText: "التقليب" }).click();
  const counter = page.locator("[role=dialog] [aria-live]");
  await counter.waitFor({ timeout: 5000 });
  const before = await counter.textContent();
  await page.keyboard.press("ArrowLeft");
  await page.waitForFunction((b) => document.querySelector("[role=dialog] [aria-live]")?.textContent !== b, before, { timeout: 5000 });
  await page.keyboard.press("Escape");
  await page.locator("[role=dialog]").waitFor({ state: "detached", timeout: 5000 });
  note(`reader: ${count} parts, roles [${roles.join(", ")}], ${coptic.length} Unicode Coptic blocks, flip mode ok`);
}

async function flowSoloExam(page, note) {
  // Answer the first question: grading must come from the server (/verify), never the client.
  const option = page.locator('[data-testid="answer-option"]:not([disabled])').first();
  await option.waitFor({ timeout: 20000 });
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/exam/individual/verify"), { timeout: 15000 }),
    option.click(),
  ]);
  if (res.status() !== 200) throw new Error(`verify ${res.status()}`);
  const body = await res.json();
  if (typeof body.isCorrect !== "boolean") throw new Error("verify response has no boolean isCorrect");
  await page.locator('[data-testid="answer-option"][disabled]').first().waitFor({ timeout: 5000 });
  note(`exam: answer graded server-side (isCorrect=${body.isCorrect})`);
}

const FLOWS = {
  "/bible": flowBible,
  "/liturgies": flowLiturgyReader,
  "/tasbeha": flowLiturgyReader,
  "/exam/individual-questions/exam-individual?level=1&count=3": flowSoloExam,
};

async function safeClickSweep(page, url, note) {
  const handles = await page.locator("button:visible, [role=button]:visible, [role=tab]:visible, summary:visible").elementHandles();
  let clicked = 0;
  for (const h of handles.slice(0, 40)) {
    if (clicked >= 15) break;
    const info = await h
      .evaluate((el) => ({
        label: [el.textContent, el.getAttribute("aria-label"), el.getAttribute("title")].join(" ").trim().slice(0, 80),
        type: el.getAttribute("type"),
        disabled: el.disabled || el.getAttribute("aria-disabled") === "true",
        inForm: !!el.closest("form"),
        connected: el.isConnected,
      }))
      .catch(() => null);
    if (!info || !info.connected || info.disabled || info.type === "submit" || info.inForm) continue;
    if (UNSAFE_LABEL.test(info.label)) continue;
    try {
      await h.click({ timeout: 1500, trial: false });
      clicked++;
      await page.waitForTimeout(250);
      await page.keyboard.press("Escape").catch(() => {});
      if (page.url().split("#")[0] !== url.split("#")[0]) {
        await page.goto(url, { waitUntil: "load", timeout: 30000 });
        await page.waitForTimeout(500);
        break; // handles are stale after navigation
      }
    } catch {
      /* hidden/overlapped/detached elements are fine to skip */
    }
  }
  note(`clicked ${clicked} controls`);
}

for (const vp of VIEWPORTS) {
  for (const route of ROUTES) {
    // Fresh context per route: isolates storage/caches and pins an Arabic browser locale so
    // next-intl's Accept-Language detection serves the default (RTL) locale instead of /en.
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      hasTouch: vp.hasTouch,
      locale: "ar-EG",
    });
    await ctx.addInitScript(() => {
      // The daily eagle has its own suite (e2e-motion.mjs).
      if (location.protocol !== "about:") localStorage.setItem("eagle_verse", "false");
      document.addEventListener("securitypolicyviolation", (e) =>
        console.error(`CSP violation: ${e.violatedDirective} blocked ${e.blockedURI} (from ${e.sourceFile || "?"}:${e.lineNumber})`),
      );
    });
    const page = await ctx.newPage();
    const issues = [];
    const notes = [];
    const note = (n) => notes.push(n);
    const probe = PROBE.test(route);
    page.on("pageerror", (e) => issues.push(`pageerror: ${String(e.message).slice(0, 200)}`));
    page.on("console", (m) => {
      const type = m.type();
      if (type !== "error" && type !== "warning") return;
      const t = m.text();
      const src = m.location()?.url || "";
      if (/Unable to create a text session/.test(t)) return; // Chrome's own on-device model service, not the site
      if (THIRD_PARTY.test(src) || THIRD_PARTY.test(t)) return;
      if (probe && /status of (404|406)/.test(t)) return;
      // Emitted now and then by headless Chrome itself (its on-device text service), not by any page script.
      if (/^Unable to create a text session because the service is not running/.test(t)) return;
      issues.push(`console.${type}: ${t.slice(0, 220)}${src ? ` @ ${src.replace(BASE, "").slice(0, 100)}` : " @ <no source>"}`);
    });
    page.on("response", (r) => {
      const u = r.url();
      if (!sameOrigin(u) || r.status() < 400 || THIRD_PARTY.test(u)) return;
      if (probe && [404, 406].includes(r.status())) return;
      issues.push(`HTTP ${r.status()} ${u.replace(BASE, "")}`);
    });
    page.on("requestfailed", (req) => {
      const u = req.url();
      const err = req.failure()?.errorText || "";
      // Aborted = cancelled by navigation/teardown or media range requests: not a defect.
      if (!sameOrigin(u) || /ERR_ABORTED/.test(err) || THIRD_PARTY.test(u)) return;
      issues.push(`requestfailed ${err} ${u.replace(BASE, "")}`);
    });

    const url = BASE + route;
    let status = 0;
    try {
      const res = await page.goto(url, { waitUntil: "load", timeout: 45000 });
      status = res?.status() ?? 0;
    } catch (e) {
      issues.push(`nav: ${String(e.message).slice(0, 120)}`);
    }
    await page.waitForTimeout(1500);

    // Scripted flows: every flow on desktop; the Bible reader also on mobile.
    if (FLOWS[route] && (vp.name === "desktop" || route === "/bible")) {
      try {
        await FLOWS[route](page, note);
      } catch (e) {
        issues.push(`flow: ${String(e.message).split("\n")[0].slice(0, 200)}`);
      }
    }

    // Media: every same-origin <audio>/<video>/<source> file must exist (preload=none never requests it).
    try {
      const media = await page.evaluate(() =>
        [...document.querySelectorAll("audio[src], video[src], source[src]")].map((e) => e.src).filter(Boolean),
      );
      for (const m of [...new Set(media)].filter(sameOrigin).slice(0, 25)) {
        // Asked by the page: in front of the live site, requests that do not come from a browser are stopped.
        const status = await page.evaluate((u) => fetch(u, { method: "HEAD" }).then((r) => r.status, () => 0), m);
        if (!status || status >= 400) issues.push(`media missing (${status || "ERR"}) ${decodeURI(m.replace(BASE, ""))}`);
      }
      if (media.length) note(`${media.length} media sources checked`);
    } catch {}

    if (!process.env.E2E_NO_CLICKS && status < 400) await safeClickSweep(page, url, note).catch(() => {});
    await page.waitForTimeout(400);

    let layout = {};
    try {
      layout = await page.evaluate(() => ({
        dir: document.documentElement.dir,
        lang: document.documentElement.lang,
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        h1: document.querySelectorAll("h1").length,
        title: document.title,
        imgNoAlt: [...document.images].filter((i) => !i.hasAttribute("alt")).length,
      }));
    } catch {}

    const expected404 = route.includes("this-route-does-not-exist");
    if (!expected404 && status >= 400) issues.push(`status ${status}`);
    if (expected404 && status !== 404) issues.push(`expected 404 got ${status}`);
    if (layout.overflowX > 2) issues.push(`horizontal overflow ${layout.overflowX}px`);
    if (!/^\/(en|cop)(\/|$)/.test(route) && layout.dir && layout.dir !== "rtl") issues.push(`dir=${layout.dir}`);
    if (layout.h1 === 0) issues.push("no <h1>");
    if (layout.imgNoAlt > 0) issues.push(`${layout.imgNoAlt} <img> without alt`);
    if (vp.name === "desktop" && !probe && !expected404 && layout.title) {
      const locale = (route.match(/^\/(en|cop)(?=\/|$)/) || [, "ar"])[1];
      // Keyed by the FINAL path: auth-gated pages redirect (e.g. /auth/profile -> /auth/signin).
      const finalPath = new URL(page.url()).pathname;
      const key = `${locale}|${layout.title}`;
      const prev = titlesByLocale.get(key);
      if (prev && prev !== finalPath) issues.push(`duplicate <title> with ${prev}: "${layout.title}"`);
      else titlesByLocale.set(key, finalPath);
    }
    results.push({ vp: vp.name, route, status, issues: [...new Set(issues)], notes, layout });
    await page.close();
    await ctx.close();
  }
}
await browser.close();

let bad = 0;
for (const r of results) {
  if (r.issues.length) {
    bad++;
    console.log(`✗ [${r.vp}] ${r.route} (${r.status})`);
    r.issues.slice(0, 8).forEach((p) => console.log(`    - ${p}`));
  }
}
const flows = results.flatMap((r) => r.notes.filter((n) => /:/.test(n)).map((n) => `[${r.vp}] ${n}`));
console.log(flows.map((f) => `  ✓ ${f}`).join("\n"));
console.log(`\n${results.length - bad}/${results.length} page-loads clean (${ROUTES.length} routes × ${VIEWPORTS.length} viewports)`);
fs.writeFileSync(process.env.E2E_OUT || "e2e-results.json", JSON.stringify(results, null, 2));
process.exit(bad ? 1 : 0);

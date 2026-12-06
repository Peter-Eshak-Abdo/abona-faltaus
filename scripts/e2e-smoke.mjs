// scripts/e2e-smoke.mjs — headless-browser smoke test of every route.
//
//   npm run build && npx next start -p 3100 &
//   BASE_URL=http://localhost:3100 node scripts/e2e-smoke.mjs
//
// Uses playwright-core + a locally installed Chrome/Edge (no browser download needed).
// For each route and viewport it asserts: HTTP < 400, no uncaught page errors, no console
// errors, no hydration warnings, no failed same-origin requests, no horizontal overflow.
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3100";
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));

const RAW_ROUTES = [
  "/ar", "/en", "/cop",
  "/ar/3zat", "/ar/about", "/ar/admin", "/ar/agpeya", "/ar/al7an", "/ar/articles",
  "/ar/auth/forgot-password", "/ar/auth/login", "/ar/auth/profile", "/ar/auth/reset-password",
  "/ar/auth/signin", "/ar/auth/signup", "/ar/bible", "/ar/bible/day", "/ar/bible/favorites",
  "/ar/calendar", "/ar/chat", "/ar/class-coordinator", "/ar/exam", "/ar/exam/exam-settings",
  "/ar/exam/exam-settings/exam-groups", "/ar/exam/individual-questions",
  "/ar/exam/individual-questions/exam-individual", "/ar/exam/quiz/dashboard", "/ar/exam/quiz/test",
  "/ar/forms", "/ar/icon-generator", "/ar/liturgies", "/ar/preparation", "/ar/readings",
  "/ar/saraha", "/ar/settings", "/ar/slides", "/ar/synaxarium", "/ar/tasbeha", "/ar/tranim",
  "/ar/privacy", "/ar/terms", "/ar/review", "/ar/prayers", "/ar/admin/reviews",
  "/ar/~offline", "/en/bible", "/cop/bible",
  // dynamic routes with bogus params -> must degrade gracefully (no crash)
  "/ar/bible/day/NOPE", "/ar/forms/not-a-uuid", "/ar/saraha/does-not-exist",
  "/ar/exam/quiz/quiz/00000000-0000-0000-0000-000000000000/join",
  // 404
  "/ar/this-route-does-not-exist",
];
// Default locale (ar) is served WITHOUT a prefix (localePrefix: "as-needed"); /ar/* 307-redirects.
const ROUTES = RAW_ROUTES.map((r) => (r === "/ar" ? "/" : r.replace(/^\/ar\//, "/")));
const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844, isMobile: true, hasTouch: true },
];

// Noise we deliberately ignore (third-party / environment, not app defects).
const IGNORE_CONSOLE = [
  /onesignal/i, /googletagmanager/i, /google-analytics/i, /vercel-scripts|_vercel\/(insights|speed-insights)/i,
  /Failed to load resource.*(favicon|supabase\.co|onesignal|vercel)/i,
  /ERR_BLOCKED_BY_CLIENT/i, /net::ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|CONNECTION)/i,
];

const results = [];
const browser = await chromium.launch({ executablePath, headless: true });

for (const vp of VIEWPORTS) {
  for (const route of ROUTES) {
    // Fresh context per route: isolates storage/caches (a shared profile accumulates SW caches and
    // eventually throws QuotaExceededError) and pins an Arabic browser locale so next-intl's
    // Accept-Language detection serves the default (RTL) locale rather than redirecting to /en.
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile, hasTouch: vp.hasTouch,
      locale: "ar-EG",
    });
    const page = await ctx.newPage();
    const issues = [];
    const consoleErrors = [];
    page.on("pageerror", (e) => issues.push(`pageerror: ${e.message.slice(0, 200)}`));
    page.on("console", (m) => {
      const t = m.text();
      if (m.type() === "error" && !IGNORE_CONSOLE.some((r) => r.test(t) || r.test(m.location().url || ""))) {
        consoleErrors.push(t.slice(0, 220));
      }
      if (/hydrat/i.test(t) && /(mismatch|did not match|error|warning)/i.test(t)) issues.push(`hydration: ${t.slice(0, 200)}`);
    });
    page.on("response", (r) => {
      const u = r.url();
      if (u.startsWith(BASE) && r.status() >= 400 && !u.includes("/api/") && !u.includes("/_vercel/")) issues.push(`HTTP ${r.status()} ${u.replace(BASE, "")}`);
    });
    let status = 0;
    try {
      const res = await page.goto(BASE + route, { waitUntil: "load", timeout: 45000 });
      status = res?.status() ?? 0;
    } catch (e) {
      issues.push(`nav: ${String(e.message).slice(0, 120)}`);
    }
    await page.waitForTimeout(1500);
    let layout = {};
    try {
      layout = await page.evaluate(() => ({
        dir: document.documentElement.dir,
        lang: document.documentElement.lang,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        h1: document.querySelectorAll("h1").length,
        title: document.title,
        imgNoAlt: [...document.images].filter((i) => !i.hasAttribute("alt")).length,
      }));
    } catch {}
    // Routes that deliberately probe bogus params / missing pages: 404/406 resource noise is expected.
    const probe = /this-route-does-not-exist|not-a-uuid|does-not-exist|\/bible\/day\/NOPE|0000-000000000000/.test(route);
    if (probe) {
      for (let i = issues.length - 1; i >= 0; i--) if (/^HTTP 404/.test(issues[i])) issues.splice(i, 1);
      for (let i = consoleErrors.length - 1; i >= 0; i--) if (/status of (404|406)/.test(consoleErrors[i])) consoleErrors.splice(i, 1);
    }
    // Next preloads a w=3840 srcset candidate the optimizer rejects (framework quirk; the real <img> loads fine).
    for (let i = issues.length - 1; i >= 0; i--) if (/^HTTP 400 \/_next\/image.*w=3840/.test(issues[i])) issues.splice(i, 1);
    const expected404 = route.includes("this-route-does-not-exist");
    if (!expected404 && status >= 400) issues.push(`status ${status}`);
    if (expected404 && status !== 404) issues.push(`expected 404 got ${status}`);
    if (layout.overflowX > 2) issues.push(`horizontal overflow ${layout.overflowX}px`);
    if (!/^\/(en|cop)(\/|$)/.test(route) && layout.dir && layout.dir !== "rtl") issues.push(`dir=${layout.dir}`);
    results.push({ vp: vp.name, route, status, consoleErrors, issues, layout });
    await page.close();
    await ctx.close();
  }
}
await browser.close();

let bad = 0;
for (const r of results) {
  const problems = [...r.issues, ...r.consoleErrors.map((c) => `console.error: ${c}`)];
  if (problems.length) {
    bad++;
    console.log(`✗ [${r.vp}] ${r.route} (${r.status})`);
    problems.slice(0, 6).forEach((p) => console.log(`    - ${p}`));
  }
}
console.log(`\n${results.length - bad}/${results.length} page-loads clean (${ROUTES.length} routes × ${VIEWPORTS.length} viewports)`);
fs.writeFileSync(process.env.E2E_OUT || "e2e-results.json", JSON.stringify(results, null, 2));
process.exit(bad ? 1 : 0);

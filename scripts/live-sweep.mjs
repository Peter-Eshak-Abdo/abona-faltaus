// scripts/live-sweep.mjs — every page of a deployment in real Chrome, laptop and phone. Reads only: it clicks nothing.
//   BASE_URL=https://abona-faltaus.vercel.app node scripts/live-sweep.mjs
// Reports: status >= 400, console errors and warnings, page errors, failed first-party requests, broken pictures,
// pages wider than the screen, a missing <h1>, controls under 24 px. Env: E2E_ROUTES, E2E_VIEWPORTS, E2E_OUT, E2E_SHOTS=dir, E2E_JOBS.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = (process.env.BASE_URL || "https://abona-faltaus.vercel.app").replace(/\/$/, "");
const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome"].find((p) => p && fs.existsSync(p));
const source = fs.readFileSync(new URL("./e2e-smoke.mjs", import.meta.url), "utf8");
const ROUTES = process.env.E2E_ROUTES?.split(",") ?? [...source.split("const ALL_ROUTES = [")[1].split("];")[0].matchAll(/"(\/[^"]*)"/g)].map((m) => m[1]);
const VIEWPORTS = [
  { name: "desktop", viewport: { width: 1440, height: 900 } },
  { name: "mobile", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: "small", viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
].filter((v) => (process.env.E2E_VIEWPORTS ?? "desktop,mobile,small").split(",").includes(v.name));
const THIRD_PARTY = /onesignal|googletagmanager|google-analytics|\/_vercel\/|va\.vercel-scripts|vercel\.live/i;
const EXPECTED = /this-route-does-not-exist|not-a-uuid|does-not-exist|\/bible\/day\/NOPE|0000-000000000000|exam\/quiz\/test/;
const SHOTS = process.env.E2E_SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, headless: !process.env.E2E_HEADED, args: ["--disable-blink-features="] });
const results = [];
async function visit(context, device, route) {
  const page = await context.newPage();
  const found = [];
  const probe = EXPECTED.test(route);
  page.on("console", (m) => {
    if (!["error", "warning"].includes(m.type()) || THIRD_PARTY.test(m.location().url + m.text())) return;
    if (probe && /404/.test(m.text())) return;
    found.push(`console.${m.type()}: ${m.text().slice(0, 220)}`);
  });
  page.on("pageerror", (e) => found.push(`pageerror: ${String(e).slice(0, 220)}`));
  page.on("response", (r) => r.url().startsWith(BASE) && !THIRD_PARTY.test(r.url()) && r.status() >= 400 && !probe && found.push(`http ${r.status()}: ${r.url().replace(BASE, "")}`));
  page.on("requestfailed", (r) => r.url().startsWith(BASE) && !/ERR_ABORTED/.test(r.failure()?.errorText ?? "") && found.push(`failed: ${r.url().replace(BASE, "")} ${r.failure()?.errorText}`));
  const started = Date.now();
  try {
    await page.goto(BASE + route, { waitUntil: "load", timeout: 45_000 });
    await page.waitForFunction(() => document.querySelector("h1") && !document.querySelector('[hidden][id^="S:"]'), null, { timeout: 20_000 }).catch(() => found.push("no <h1> after 20 s"));
    await page.waitForTimeout(1500);
    const seen = await page.evaluate(() => {
      const de = document.documentElement;
      const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
      return {
        over: de.scrollWidth - de.clientWidth,
        broken: [...document.images].filter((i) => i.complete && !i.naturalWidth && shown(i)).map((i) => i.currentSrc || i.src),
        small: [...document.querySelectorAll("button:not([data-verse] *, sup *), a[role=button], [role=switch], [role=tab]")].filter((b) => shown(b) && !b.closest(".sr-only") && !b.closest(`[id^="verse-"]`) && /* a verse number: the whole verse takes the tap */ (b.getBoundingClientRect().height < 24 || b.getBoundingClientRect().width < 24)).map((b) => (b.getAttribute("aria-label") || b.textContent || b.className).trim().slice(0, 40)),
        dir: de.dir, title: document.title,
      };
    });
    if (seen.over > 1) found.push(`overflow ${seen.over}px`);
    for (const b of seen.broken) found.push(`broken picture: ${b}`);
    if (seen.small.length) found.push(`small controls: ${[...new Set(seen.small)].slice(0, 5).join(" | ")}`);
    if (/^\/(en|cop)/.test(route) ? seen.dir !== "ltr" : seen.dir !== "rtl") found.push(`dir=${seen.dir}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${device}${route.replace(/[^a-z0-9]+/gi, "_")}.jpg`), type: "jpeg", quality: 55 });
  } catch (e) {
    found.push(`visit: ${String(e).split("\n")[0].slice(0, 200)}`);
  }
  results.push({ device, route, ms: Date.now() - started, found: [...new Set(found)] });
  await page.close();
}
await Promise.all(
  VIEWPORTS.flatMap((v) => ["ar", "en", "cop"].map((lang) => [v, lang])).map(async ([{ name, ...device }, lang]) => {
    // A visit to /en is remembered in a cookie, so every language has its own browser context.
    const routes = ROUTES.filter((r) => (r.match(/^\/(en|cop)(?=\/|$)/)?.[1] ?? "ar") === lang);
    if (!routes.length) return;
    const context = await browser.newContext({ ...device, locale: "ar-EG", timezoneId: "Africa/Cairo" });
    // One visit first: the host's bot check is solved once per visitor.
    const first = await context.newPage();
    await first.goto(BASE, { waitUntil: "load" });
    await first.waitForSelector("h1", { timeout: 40_000 }).catch(() => console.log(name, "the first page never showed its title"));
    await first.close();
    const queue = [...routes];
    await Promise.all(Array.from({ length: Number(process.env.E2E_JOBS ?? 3) }, async () => { for (let r; (r = queue.shift()); ) await visit(context, name, r); }));
    await context.close();
  }),
);
await browser.close();
const bad = results.filter((r) => r.found.length);
for (const r of bad) console.log(`✗ ${r.device} ${r.route}\n    ${r.found.slice(0, 6).join("\n    ")}`);
console.log(`\n${results.length - bad.length}/${results.length} clean; slowest: ${results.sort((a, b) => b.ms - a.ms).slice(0, 4).map((r) => `${r.route} ${r.ms}ms`).join(", ")}`);
if (process.env.E2E_OUT) fs.writeFileSync(process.env.E2E_OUT, JSON.stringify(results, null, 1));
process.exit(bad.length ? 1 : 0);

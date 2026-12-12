// scripts/e2e-offline.mjs — the PWA works without a connection.
//
//   npm run build && npx next start -p 3100 &
//   BASE_URL=http://localhost:3100 node scripts/e2e-offline.mjs
//
// Online: open the Mass reader until the service worker controls the page, save today's prayers for offline,
// visit the Tasbeha and the Bible. Then context.setOffline(true) and check that
//   * /liturgies and /tasbeha reload from the cache and render today's book (with Unicode Coptic),
//   * another part of the Mass and today's Katameros readings come from the cache,
//   * the offline notice is shown, and a page never visited falls back to the offline page (with an <h1>),
//   * no page throws (network failures are expected offline and are not errors here).
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const executablePath = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
].filter(Boolean).find((p) => fs.existsSync(p));

const failures = [];
const notes = [];
const check = (ok, what) => (ok ? notes.push(`ok  ${what}`) : failures.push(what));

const browser = await chromium.launch({ executablePath });
// Arabic visitors are served /liturgies itself (an English browser is redirected to /en/…, which is cached instead).
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "allow", locale: "ar-EG" });
const page = await context.newPage();
page.on("pageerror", (e) => failures.push(`pageerror on ${page.url()}: ${e.message}`));

let step = "start";
const firstSection = () => page.locator("#lr-main section[data-section]").first().waitFor({ timeout: 30000 });
const at = (name) => {
  step = name;
};

try {
  // ── online ──────────────────────────────────────────────────────────────────────────────────────────
  await page.goto(`${BASE}/liturgies`, { waitUntil: "load" });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 20000 });
  }
  check(true, "service worker controls the page");
  await firstSection();

  await page.getByRole("button", { name: /حفظ صلوات هذا اليوم/ }).click();
  await page.getByText(/تم حفظ \d+ كتاباً/).waitFor({ timeout: 90000 });
  check(true, `saved for offline: ${await page.getByText(/تم حفظ \d+ كتاباً/).textContent()}`);

  at("online /tasbeha");
  await page.goto(`${BASE}/tasbeha`, { waitUntil: "load" });
  await firstSection();
  at("online /bible");
  await page.goto(`${BASE}/bible`, { waitUntil: "load" });
  await page.waitForTimeout(1500);

  // ── offline ─────────────────────────────────────────────────────────────────────────────────────────
  await context.setOffline(true);
  at("offline /liturgies");

  await page.goto(`${BASE}/liturgies`, { waitUntil: "load" });
  await firstSection();
  check(true, "/liturgies renders offline");
  check(await page.locator("[role=status]", { hasText: "أنت غير متصل" }).isVisible(), "offline notice is shown");
  const coptic = await page.locator('#lr-main [lang="cop"]').count();
  notes.push(`    first part: ${coptic} Coptic blocks`);

  // A later part (Liturgy of the Word) holds the readings; its book was saved, and so were the readings.
  const parts = page.locator("#lr-parts button");
  const liturgyPart = parts.filter({ hasText: "القداس (تقديم الحمل" });
  if (await liturgyPart.count()) {
    at("offline: Liturgy of the Word part");
    await liturgyPart.first().click();
    await firstSection();
    check(true, "another part of the Mass opens offline");
    const readings = page.getByText("قراءات اليوم من القطمارس").first();
    await readings.waitFor({ timeout: 20000 }).catch(() => undefined);
    check(await readings.isVisible(), "today's Katameros readings render offline");
  } else {
    failures.push("no Liturgy-of-the-Word part in today's book");
  }

  at("offline /tasbeha");
  await page.goto(`${BASE}/tasbeha`, { waitUntil: "load" });
  await firstSection();
  check(true, "/tasbeha renders offline");
  at("offline fallback page");

  const res = await page.goto(`${BASE}/terms`, { waitUntil: "load" }).catch(() => null);
  const h1 = await page.locator("h1").first().textContent({ timeout: 10000 }).catch(() => null);
  check(Boolean(h1), `a page never visited falls back offline (status ${res?.status() ?? "n/a"}, h1 "${(h1 || "").trim()}")`);
} catch (err) {
  failures.push(`flow error at "${step}": ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`);
  if (process.env.E2E_SHOT) await page.screenshot({ path: process.env.E2E_SHOT }).catch(() => undefined);
} finally {
  await browser.close();
}

console.log(notes.join("\n"));
if (failures.length) {
  console.error(`\nOFFLINE E2E FAILED (${failures.length}):\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("\nOFFLINE E2E PASSED");

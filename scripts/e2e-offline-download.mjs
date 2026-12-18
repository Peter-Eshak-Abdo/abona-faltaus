// scripts/e2e-offline-download.mjs — the offline promise, on a phone (360×800), against a production build:
//   1. Settings → "Save all for offline" → real progress → the check at the end says every file is there;
//   2. airplane mode, then a NEW page opened directly on each address (a cold start): the page itself, never "offline";
//   3. changes made meanwhile wait on the device and are sent once, by themselves, when the connection is back;
//   4. "Clear" does not break the next cold start.
//   BASE_URL=http://localhost:3100 [E2E_LOCALE=en-US] node scripts/e2e-offline-download.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3100";
const LOCALE = process.env.E2E_LOCALE || "ar-EG";
const prefix = LOCALE.startsWith("ar") ? "" : `/${LOCALE.slice(0, 2)}`;
const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && fs.existsSync(p));
// The addresses people start from, in every spelling the app must understand. "→" = where it has to end.
const STARTS = [
  ["/", "/"], ["/ar", "/"], ["/?source=pwa", "/"], ["/prayers", "/prayers"], ["/prayers/", "/prayers"], ["/bible", "/bible"], ["/al7an", "/al7an"],
  ["/agpeya", "/agpeya"], ["/liturgies", "/liturgies"], ["/mass", "/liturgies"], ["/tasbeha", "/tasbeha"], ["/katamaros", "/readings"], ["/synaxarium", "/synaxarium"],
  ["/settings", "/settings"], ["/exam/individual-questions", "/exam/individual-questions"], ["/calendar", "/calendar"], ["/daily-verse", "/daily-verse"],
];
const CONTENT = { "/bible": '[id^="verse-"]', "/daily-verse": "blockquote", "/al7an": 'main >> text=/^\\d+:\\d\\d$/', "/synaxarium": "main h2" };

const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
};
setTimeout(() => (console.error("timeout"), process.exit(2)), 240_000).unref();

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, locale: LOCALE, serviceWorkers: "allow" });
const pageErrors = [];
context.on("page", (p) => p.on("pageerror", (e) => pageErrors.push(`${p.url()}: ${e.message}`)));

/** A cold start: a new page whose first request is this address. */
async function coldStart([from, to]) {
  const page = await context.newPage();
  const want = (prefix + to).replace(/(.)\/$/, "$1");
  try {
    await page.goto(BASE + from, { waitUntil: "load", timeout: 15_000 });
    const selector = CONTENT[to] ?? "h1";
    await page.locator(selector).first().waitFor({ timeout: 10_000 });
    const seen = await page.evaluate(() => ({ path: location.pathname, h1: document.querySelector("h1")?.textContent?.trim() ?? "", text: document.body.innerText.trim().length, styled: getComputedStyle(document.body).fontFamily }));
    const offlinePage = /غير متصل|You.?re offline|You are offline/i.test(seen.h1);
    return { ok: seen.path === want && !!seen.h1 && !offlinePage && seen.text > 80, detail: `${seen.path} "${seen.h1.slice(0, 40)}"` };
  } catch (e) {
    return { ok: false, detail: `${page.url()} ${e.message.split("\n")[0]}` };
  } finally {
    await page.close();
  }
}
const startAll = async (label, starts) => {
  for (let i = 0; i < starts.length; i += 3)
    await Promise.all(starts.slice(i, i + 3).map(async (s) => {
      const { ok, detail } = await coldStart(s);
      check(`${label} ${s[0]}`, ok, detail);
    }));
};

try {
  let page = await context.newPage();
  await page.goto(`${BASE}/settings`, { waitUntil: "load" });
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload({ waitUntil: "load" });

  const before = Date.now();
  await page.getByRole("button", { name: /حفظ الكل بدون إنترنت|Save all for offline/ }).click();
  const seen = new Set();
  const verified = page.getByTestId("offline-verified");
  while (!(await verified.isVisible())) {
    const now = await page.getByRole("progressbar").first().getAttribute("aria-valuenow", { timeout: 1000 }).catch(() => null);
    if (now) seen.add(Number(now));
    if (Date.now() - before > 120_000) throw new Error("the download did not finish");
    await page.waitForTimeout(100);
  }
  check("Download All: progress counts real files, then a check confirms them", seen.size >= 3, `${seen.size} steps seen; ${await verified.innerText()}`);

  await context.setOffline(true);
  await page.close();
  await startAll("offline cold start", STARTS);

  // A question written offline (the simplest change without an account: a report) waits and is sent once.
  const sent = [];
  await context.route("**/api/report-issue", (route) => {
    sent.push(route.request().headers()["idempotency-key"]);
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  page = await context.newPage();
  await page.goto(`${BASE}${prefix || "/"}`, { waitUntil: "load" });
  await page.evaluate(
    () =>
      new Promise((done, fail) => {
        const open = indexedDB.open("abona-outbox", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("requests", { keyPath: "id" });
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("requests", "readwrite");
          tx.objectStore("requests").put({ id: crypto.randomUUID(), kind: "report", url: "/api/report-issue", method: "POST", body: { code: "e2e" }, createdAt: Date.now(), attempts: 0, nextAt: 0 });
          tx.oncomplete = () => (open.result.close(), done());
        };
      }),
  );
  await page.reload({ waitUntil: "load" });
  const badge = page.getByTestId("outbox-pending");
  await badge.waitFor({ timeout: 10_000 });
  check("a change made offline waits on the device and says so", (await badge.innerText()).includes("1"), await badge.innerText());
  await context.setOffline(false);
  await badge.waitFor({ state: "detached", timeout: 15_000 });
  await page.waitForTimeout(1500);
  check("it is sent by itself, once, when the connection is back", sent.length === 1 && /^[0-9a-f-]{36}$/.test(sent[0] ?? ""), `${sent.length} request(s)`);

  await page.goto(`${BASE}${prefix}/settings`, { waitUntil: "load" });
  page.on("dialog", (d) => void d.accept());
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: /مسح المحفوظ والتحديث|Clear and refresh/ }).click()]);
  await page.evaluate(async () => {
    const count = async (name) => (await (await caches.open(name)).keys()).length;
    for (let i = 0; i < 80; i++) {
      if ((await count("pages-cache")) >= 16 && (await count("bible-chunks")) >= 4) return;
      await new Promise((r) => setTimeout(r, 500));
    }
  });
  await page.close();
  await context.setOffline(true);
  await startAll("after clearing, offline", STARTS.slice(0, 6));
  check("no page error", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
} catch (e) {
  check("run", false, e.message.split("\n")[0]);
} finally {
  await browser.close();
}
console.log(`\n${results.filter(Boolean).length}/${results.length} offline checks passed (${LOCALE})`);
process.exit(results.every(Boolean) ? 0 : 1);

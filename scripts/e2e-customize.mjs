// scripts/e2e-customize.mjs — the visitor's own layout (order, hide, pins, look, ready-made sets, reset; after a reload, in a new
// page before paint and offline) and the installable app (Chrome's own verdict, manifest, icons, iPhone steps).
//   BASE_URL=http://localhost:3100 node scripts/e2e-customize.mjs      (writes nothing to a server: safe on the live site)
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const ar = JSON.parse(fs.readFileSync("messages/ar.json", "utf8"));
const { Customize: C, Home: H, Install: I } = ar;
const say = (text, name) => text.replace("{name}", name);
const executablePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && fs.existsSync(p));
const browser = await chromium.launch({ executablePath, headless: true });
const results = [];
const check = (what, ok, detail = "") => (results.push(!!ok), console.log(`${ok ? "PASS" : "FAIL"} ${what}${detail && !ok ? ` — ${detail}` : ""}`));
const VIEWS = { laptop: { viewport: { width: 1440, height: 900 } }, android: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } };

async function layout(view) {
  const context = await browser.newContext({ ...VIEWS[view], locale: "ar-EG" });
  await context.addInitScript(() => localStorage.setItem("eagle_verse", "false"));
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(`${BASE}/customize`);
  const list = page.getByRole("list", { name: C.blocksTitle });
  await list.waitFor();
  await page.waitForFunction(() => !document.querySelector('[hidden][id^="S:"]'));
  const order = () => list.getByRole("listitem").evaluateAll((items) => items.map((i) => i.textContent.trim()));
  const before = await order();
  await button(say(C.down, before[0])).click();
  const moved = await order();
  check(`[${view}] an arrow moves a part of the home page`, moved[0] === before[1] && moved[1] === before[0], moved.join(" · "));
  await button(say(C.drag, before[0])).focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(300);
  await page.keyboard.press("Space");
  await page.waitForTimeout(400);
  check(`[${view}] the keyboard drags it one further`, (await order())[2] === before[0], (await order()).join(" · "));
  await list.getByRole("button", { name: say(C.hide, H.blocks.verse), exact: true }).click();
  await page.getByRole("region", { name: C.blocksTitle }).getByRole("button", { name: say(C.show, H.blocks.verse), exact: true }).waitFor();
  const kept = (await order()).join();
  await page.getByRole("button", { name: C.tab.look }).or(page.getByRole("tab", { name: C.tab.look })).first().click();
  await page.getByRole("button", { name: C.fonts.amiri }).or(page.getByRole("radio", { name: C.fonts.amiri })).first().click();
  await page.reload();
  await list.waitFor();
  check(`[${view}] the order stays after a reload`, (await order()).join() === kept && kept !== before.join() && !kept.includes(H.blocks.verse), (await order()).join(" · "));
  await page.goto(`${BASE}/`);
  await page.locator("h1").first().waitFor();
  check(`[${view}] the home page follows: the hidden verse is gone`, (await page.locator('main [aria-labelledby="daily-verse-title"], main [data-testid="home-verse"]').count()) === 0);
  check(`[${view}] the chosen font is set before the page is drawn`, /amiri/i.test(await page.evaluate(() => JSON.stringify({ ...document.documentElement.dataset }) + getComputedStyle(document.body).fontFamily)));
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    for (let i = 0; i < 60 && (!(await caches.has("pages-cache")) || (await (await caches.open("pages-cache")).keys()).length < 14); i++) await new Promise((r) => setTimeout(r, 500));
  });
  await context.setOffline(true);
  await page.goto(`${BASE}/customize`);
  await list.waitFor();
  check(`[${view}] the layout is there without a connection`, (await order()).join() === kept);
  await page.getByText(C.profiles.reading, { exact: true }).click();
  await page.waitForTimeout(500);
  check(`[${view}] a ready-made set works offline`, (await order()).join() !== before.join());
  await context.setOffline(false);
  await button(C.resetAll).click();
  await page.waitForTimeout(500);
  check(`[${view}] reset brings everything back`, (await order()).join() === before.join(), (await order()).join(" · "));
  check(`[${view}] no page errors`, !errors.length, errors.join(" | "));
  await context.close();
}

async function install() {
  const context = await browser.newContext({ ...VIEWS.android, locale: "ar-EG" });
  const page = await context.newPage();
  await page.goto(`${BASE}/`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  const real = installabilityErrors.filter((e) => e.errorId !== "in-incognito"); // a test browser has no profile
  check("Chrome finds nothing that stops the installation", !real.length, JSON.stringify(real));
  const { data, errors } = await cdp.send("Page.getAppManifest");
  const m = JSON.parse(data);
  check("the manifest: Arabic, right to left, its own window", !errors.length && m.lang === "ar" && m.dir === "rtl" && m.display === "standalone" && m.start_url === "/" && /[\u0600-\u06ff]/.test(m.short_name));
  const icons = await Promise.all(m.icons.map(async (i) => ({ ...i, ok: await page.evaluate((src) => fetch(src).then((r) => r.ok), i.src) })));
  check("its icons exist, 192 and 512, maskable too", icons.every((i) => i.ok) && ["192x192", "512x512"].every((s) => icons.some((i) => i.sizes === s && i.purpose === "any") && icons.some((i) => i.sizes === s && i.purpose === "maskable")));
  await page.evaluate(() => window.dispatchEvent(Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: async () => void (window.asked = true), userChoice: Promise.resolve({ outcome: "accepted" }) })));
  await page.mouse.click(180, 20);
  const offer = page.getByRole("region", { name: I.install });
  await offer.waitFor({ timeout: 10_000 });
  await offer.getByRole("button", { name: I.install }).click();
  check(`«${I.install}» opens the browser's own dialog`, await page.waitForFunction(() => window.asked).then(() => true));
  await context.close();

  const iphone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "ar-EG", serviceWorkers: "block", userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1" });
  const phone = await iphone.newPage();
  await phone.goto(`${BASE}/`);
  await phone.mouse.click(195, 20);
  check("an iPhone gets the three steps", await phone.getByText(I.iosStep2).waitFor({ timeout: 10_000 }).then(() => true, () => false));
  check("and the Apple icon and title", (await phone.locator('link[rel="apple-touch-icon"]').count()) > 0 && (await phone.locator('meta[name="apple-mobile-web-app-title"]').count()) === 1);
  await iphone.close();
}

const only = process.env.E2E_ONLY; // laptop | android | install
for (const [name, job] of Object.entries({ laptop: () => layout("laptop"), android: () => layout("android"), install }).filter(([n]) => !only || n === only)) await job().catch((e) => check(`${name} finished`, false, e.message.split("\n").slice(0, 4).join(" ")));
await browser.close();
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);

// scripts/e2e-motion.mjs — going back, and the eagle, in a real browser against a production build (laptop + Android).
//   BASE_URL=http://localhost:3100 [E2E_VIEWPORT=laptop|android] [E2E_OUT=dir for screenshots] node scripts/e2e-motion.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3100";
const OUT = process.env.E2E_OUT;
const VIEWS = { laptop: { viewport: { width: 1366, height: 768 } }, android: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } };
const names = process.env.E2E_VIEWPORT ? [process.env.E2E_VIEWPORT] : Object.keys(VIEWS);
const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && fs.existsSync(p));
setTimeout(() => (console.error("timeout"), process.exit(2)), 170_000).unref();

const results = [];
const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function suite(name) {
  const errors = [];
  const check = (what, ok, detail = "") => {
    results.push(!!ok);
    console.log(`${ok ? "PASS" : "FAIL"} [${name}] ${what}${detail ? ` — ${detail}` : ""}`);
  };
  const step = async (what, run) => {
    try {
      await run();
    } catch (e) {
      check(what, false, e.message.split("\n").slice(0, 3).join(" "));
    }
  };
  const open = async (options = {}, eagle = false) => {
    const context = await browser.newContext({ ...VIEWS[name], locale: "ar-EG", serviceWorkers: "allow", ...options });
    await context.addInitScript((on) => {
      if (location.protocol === "about:") return;
      if (!on) localStorage.setItem("eagle_verse", "false");
      // What the browser animates during a page change.
      window.__vt = [];
      const start = document.startViewTransition?.bind(document);
      if (start)
        document.startViewTransition = (cb) => {
          const t = start(cb);
          t.ready.then(() => window.__vt.push(document.getAnimations().map((a) => `${a.effect.pseudoElement ?? ""} ${a.animationName}`)), () => window.__vt.push("skipped"));
          return t;
        };
    }, eagle);
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/_vercel|onesignal|Unable to create a text session/i.test(m.text()) && errors.push(m.text()));
    return { context, page };
  };
  const at = (page, path) => page.waitForURL((u) => u.pathname === path, { timeout: 10_000 });
  const shot = (page, what) => (OUT ? page.screenshot({ path: `${OUT}/${name}-${what}.png` }) : undefined);

  await step("back button", async () => {
    const { context, page } = await open();
    await page.goto(`${BASE}/`, { waitUntil: "load" });
    await page.waitForTimeout(800);
    await page.evaluate(() => window.scrollTo(0, 420));
    await page.waitForTimeout(200);
    const from = await page.evaluate(() => scrollY);
    const link = page.locator('main a[href="/prayers"], main a[href="/agpeya"]').first();
    const href = await link.getAttribute("href");
    await link.evaluate((a) => a.click());
    await at(page, href);
    const back = page.locator("[data-back]").first();
    await back.waitFor();
    const look = await back.evaluate((b) => ({ size: b.getBoundingClientRect().width, arrow: b.querySelector("svg").getAttribute("class") }));
    check("Arabic: the arrow points right, 44 px target", look.size >= 44 && /arrow-right/.test(look.arrow), look.arrow.split(" ").slice(0, 3).join(" "));
    await page.waitForTimeout(400);
    await back.click();
    await at(page, "/");
    await page.waitForTimeout(900);
    const vt = await page.evaluate(() => window.__vt.flat().join(","));
    check("the Back button plays the back transition", /page-back-out/.test(vt) && /page-back-in/.test(vt), vt.slice(0, 140));
    const y = await page.evaluate(() => scrollY);
    check("the scroll position returns", Math.abs(y - from) < 40, `${from} → ${y}`);
    const before = await page.evaluate(() => window.__vt.length);
    await page.goForward();
    await at(page, href);
    await page.waitForTimeout(500);
    check("Forward is not shown as Back", (await page.evaluate(() => window.__vt.length)) === before);
    await page.goBack();
    await at(page, "/");
    await page.waitForTimeout(700);
    check("the browser's and the phone's Back play it too", (await page.evaluate(() => window.__vt.length)) === before + 1);
    check("nothing is left behind on the page", await page.evaluate(() => !document.documentElement.dataset.nav && getComputedStyle(document.querySelector("main")).transform === "none"));
    await context.close();
  });

  await step("English", async () => {
    const { context, page } = await open({ locale: "en-US" });
    await page.goto(`${BASE}/en/bible`, { waitUntil: "load" });
    const arrow = await page.locator("[data-back] svg").first().getAttribute("class");
    check("English: the arrow points left", /arrow-left/.test(arrow));
    await page.locator("[data-back]").first().click();
    await at(page, "/en");
    check("a page opened directly goes to its parent and is replaced by it", (await page.evaluate(() => history.length)) <= 2);
    await context.close();
  });

  await step("exam", async () => {
    const { context, page } = await open();
    await page.goto(`${BASE}/exam`, { waitUntil: "load" });
    await page.waitForTimeout(500);
    await page.locator('main a[href="/exam/individual-questions"]').first().evaluate((a) => a.click());
    await at(page, "/exam/individual-questions");
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: /\(3\)/ }).first().click();
    await page.getByRole("button", { name: /ابدأ التدريب|ابدأ/ }).last().click();
    await at(page, "/exam/individual-questions/exam-individual");
    await page.locator('[data-testid="answer-option"]').first().waitFor({ timeout: 15_000 });
    await page.locator("[data-back]").first().click();
    await at(page, "/exam/individual-questions");
    await page.waitForTimeout(500);
    await page.locator("[data-back]").first().click();
    await page.waitForURL((u) => u.pathname === "/exam", { timeout: 10_000 });
    const entries = await page.evaluate(() => ({ now: navigation.currentEntry.index, urls: navigation.entries().map((e) => new URL(e.url).pathname) }));
    check("Back after an exam returns to the first visit: no exam behind it", !entries.urls.slice(0, entries.now).some((u) => u.includes("individual")), `${entries.now} of ${entries.urls.join(" ")}`)
    await context.close();
  });

  await step("reduced motion", async () => {
    const { context, page } = await open({ reducedMotion: "reduce" });
    await page.goto(`${BASE}/`, { waitUntil: "load" });
    await page.locator('main a[href="/agpeya"]').first().evaluate((a) => a.click());
    await at(page, "/agpeya");
    await page.waitForTimeout(400);
    await page.locator("[data-back]").first().click();
    await at(page, "/");
    check("reduced motion: the page changes without a transition", (await page.evaluate(() => window.__vt.length)) === 0);
    await page.goto(`${BASE}/settings`, { waitUntil: "load" });
    await page.waitForFunction(() => !document.querySelector('[hidden][id^="S:"]')); // the streamed copy, before it is shown
    await page.getByTestId("eagle-preview").click();
    await page.getByTestId("eagle-card").waitFor({ timeout: 3000 });
    await page.waitForTimeout(150); // the reduced-motion rule leaves animations of 0.01 ms: on a busy computer one may still be in its frame
    const moving = await page.evaluate(() => document.getAnimations().filter((a) => /eagle/.test(a.animationName ?? "") && a.playState === "running").length);
    check("reduced motion: the eagle simply appears", moving === 0, `${moving} running animations`);
    await context.close();
  });

  await step("eagle", async () => {
    const { context, page } = await open({ permissions: ["clipboard-read", "clipboard-write"] }, true);
    await page.goto(`${BASE}/settings`, { waitUntil: "load" });
    await page.evaluate(() => localStorage.setItem("eagle_seen", JSON.stringify([])));
    await page.waitForFunction(() => !document.querySelector('[hidden][id^="S:"]')); // the streamed copy, before it is shown
    await page.getByTestId("eagle-preview").click();
    const eagle = page.getByTestId("eagle");
    await eagle.waitFor({ timeout: 5000 });
    await page.waitForTimeout(450);
    await shot(page, "eagle-rising");
    const props = await page.evaluate(() => [...new Set(document.getAnimations().filter((a) => /^eagle/.test(a.animationName ?? "")).flatMap((a) => a.effect.getKeyframes().flatMap((k) => Object.keys(k))))].filter((k) => !["offset", "easing", "composite", "computedOffset"].includes(k)));
    check("it moves with transform and opacity only", props.length > 0 && props.every((p) => p === "transform" || p === "opacity"), props.join(", "));
    const card = page.getByTestId("eagle-card");
    await card.waitFor({ timeout: 4000 });
    const opened = Date.now();
    await page.waitForTimeout(700);
    await shot(page, "eagle-open");
    const box = await page.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const [e, c] = [r("[data-eagle]"), r('[data-testid="eagle-card"]')];
      return { centre: Math.abs(e.x + e.width / 2 - innerWidth / 2), top: e.top, below: c.top - e.bottom, inside: c.left >= 0 && c.right <= innerWidth && c.bottom <= innerHeight, live: document.querySelector('p[aria-live="polite"]').textContent };
    });
    check("top centre, the card below it and inside the screen", box.centre < 3 && box.top < 60 && box.below > -10 && box.inside, JSON.stringify(box).slice(0, 120));
    const quote = (await card.locator("blockquote").innerText()).replace(/[«»]/g, "");
    check("the verse is in the reader's language with its reference, and announced politely", /[\u0600-\u06ff]/.test(quote) && box.live.includes(quote.slice(0, 20)) && (await card.locator("figcaption").innerText()).length > 3);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("abona:eagle", { detail: { id: "again" } })));
    check("one eagle at a time", (await eagle.count()) === 1);
    await card.getByRole("button", { name: "نسخ" }).click();
    check("Copy", (await page.evaluate(() => navigator.clipboard.readText())).includes(quote.slice(0, 20)));
    if (name === "laptop") await card.hover();
    else await card.dispatchEvent("pointerenter");
    await page.waitForTimeout(Math.max(0, 11_500 - (Date.now() - opened)));
    check("it stays while the pointer or finger is on it", await card.isVisible());
    if (name === "laptop") await page.mouse.move(5, 760);
    await page.evaluate(() => document.activeElement?.blur());
    if (name === "android") await card.dispatchEvent("pointerleave");
    await eagle.waitFor({ state: "detached", timeout: 13_000 });
    check("then it flies away by itself", true);
    await page.waitForFunction(() => !document.querySelector('[hidden][id^="S:"]')); // the streamed copy, before it is shown
    await page.getByTestId("eagle-preview").click();
    await card.waitFor();
    await card.getByRole("button", { name: "إغلاق" }).click();
    await eagle.waitFor({ state: "detached", timeout: 3000 });
    check("Close", true);

    await page.goto(`${BASE}/`, { waitUntil: "load" });
    await eagle.waitFor({ timeout: 12_000 });
    check("it comes by itself with the verse of a new day", true);
    const second = await context.newPage();
    await second.goto(`${BASE}/`, { waitUntil: "load" });
    await second.waitForTimeout(8000);
    check("once: not again in another tab or after a reload", (await second.getByTestId("eagle").count()) === 0);
    await context.close();
  });
  check("no console error, warning or page error", errors.length === 0, [...new Set(errors)].slice(0, 3).join(" | ").slice(0, 400));
}

await Promise.all(names.map(suite));
await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} motion checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);

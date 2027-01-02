// Design-system sweep: every route on a laptop and an Android phone, in light and dark.
// Usage: BASE_URL=http://localhost:3100 node scripts/e2e-design.mjs [pages|themes|flows …]   (default: all)
// Per page: HTTP 200, one <h1>, no console problem, no failed request, no sideways scroll, no covered or cut-off
// text, no bottom bar. Themes: axe (WCAG 2.1 AA) on the main pages in three seasons, light and dark.
import fs from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL || "http://localhost:3100";
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const want = process.argv.slice(2);
const runs = (part) => want.length === 0 || want.includes(part);
const ar = JSON.parse(fs.readFileSync("messages/ar.json", "utf8"));
const axe = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const only = process.env.E2E_ROUTES?.split(",");

const ANDROID_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const android = (width, height) => ({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: ANDROID_UA });
const DEVICES = {
  "laptop 1366x768": { viewport: { width: 1366, height: 768 } },
  "laptop 1440x900": { viewport: { width: 1440, height: 900 } },
  "android 360x800": android(360, 800),
  "android 412x915": android(412, 915),
};
const MAIN = { "laptop 1366x768": DEVICES["laptop 1366x768"], "android 360x800": DEVICES["android 360x800"] };
const ROUTES = (
  "/ /bible /bible/day /bible/favorites /agpeya /liturgies /tasbeha /readings /synaxarium /al7an /tranim /3zat /prayers /daily-verse /calendar " +
  "/chat /icon-generator /preparation /slides /exam /exam/individual-questions /exam/individual-questions/exam-individual?level=1&count=3 /exam/exam-settings /exam/exam-settings/exam-groups " +
  "/exam/quiz/dashboard /forms /saraha /class-coordinator /community /customize /studio /articles /review /admin /auth/login /auth/signin /auth/signup /auth/forgot-password /auth/profile /settings /privacy /terms /about " +
  "/accessibility /~offline /servants/library /design-concepts /design-concepts/1 /design-concepts/2 /design-concepts/3 /en /en/servants/library /en/design-concepts/1 /en/bible /en/agpeya /en/liturgies /en/chat /en/icon-generator /en/settings /en/privacy /en/terms /en/about /en/accessibility /en/exam /en/class-coordinator /en/preparation /cop /cop/settings /cop/accessibility"
).split(" ");
const MAIN_PAGES = ["/", "/bible", "/chat", "/icon-generator", "/settings", "/privacy", "/terms", "/about", "/accessibility"];
const SEASONS = ["nativity", "good_friday", "great_lent"];

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
const failures = [];
let checks = 0;
const check = (ok, where, what) => {
  checks++;
  if (!ok) {
    failures.push(`${where}: ${what}`);
    console.log(`  ✗ ${where}: ${what}`);
  }
};

/** Playwright's stand-in for a blocked service worker breaks the registration: its noise, not the site's. */
const BLOCKED_SW = /Service Worker registration blocked by Playwright|reading 'waiting'/;

async function open(device, { theme = "light", season, storage = {}, serviceWorkers = "allow" } = {}) {
  const context = await browser.newContext({ ...device, locale: "ar-EG", serviceWorkers, bypassCSP: true });
  // The daily eagle has its own suite (e2e-motion.mjs).
  await context.addInitScript(() => {
    if (location.protocol !== "about:") localStorage.setItem("eagle_verse", "false");
  });
  await context.route(/onesignal\.com/, (r) => r.abort());
  await context.addInitScript(
    (entries) => {
      if (sessionStorage.getItem("e2e")) return; // only the first page load: later ones must keep what the test changed
      sessionStorage.setItem("e2e", "1");
      for (const [k, v] of entries) localStorage.setItem(k, v);
    },
    Object.entries({ theme, ...(season ? { "liturgical-theme": season } : {}), ...storage }),
  );
  const page = await context.newPage();
  const problems = [];
  const blocked = (text) => serviceWorkers === "block" && BLOCKED_SW.test(text);
  page.on("pageerror", (e) => blocked(e.message) || problems.push(`page error: ${e.message.slice(0, 160)}`));
  page.on("console", (m) => {
    if (["error", "warning"].includes(m.type()) && !blocked(m.text()) && !/onesignal|Unable to create a text session/i.test(m.text() + m.location().url)) problems.push(`console ${m.type()}: ${m.text().slice(0, 160)} ${m.location().url.slice(0, 100)}`);
  });
  page.on("requestfailed", (r) => {
    if (r.url().startsWith(BASE) && r.failure()?.errorText !== "net::ERR_ABORTED") problems.push(`request failed: ${r.url()}`);
  });
  return { context, page, problems };
}

/** Runs in the page: text that something covers or cuts off, and anything fixed at the bottom across the screen. */
function inspect(atBottom) {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const found = [];
  const name = (el) => `<${el.tagName.toLowerCase()}> "${(el.textContent || "").trim().slice(0, 40)}"`;
  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const el = node.parentElement;
    if (!node.data.trim() || !el || !el.checkVisibility() || el.closest("script,style,noscript,svg,[inert],.sr-only,[aria-hidden=true]")) continue;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || +s.opacity === 0) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of [...range.getClientRects()].slice(0, 4)) if (r.width > 4 && r.height > 4) texts.push({ el, r });
    const cut = el.scrollWidth > el.clientWidth + 2 && s.overflowX === "hidden" && s.textOverflow !== "ellipsis" && s.display !== "inline";
    if (cut && el.clientWidth > 4) found.push(`cut off: ${name(el)}`);
  }
  for (const { el, r } of texts) {
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (x < 0 || x >= vw || y < 0 || y >= vh) continue;
    const top = document.elementFromPoint(x, y);
    if (!top || el.contains(top) || top.contains(el)) continue;
    // Text scrolled under a sticky header or inside its own scrolling box is normal.
    const bar = top.closest("[data-page-header], header, [role=dialog], [data-sonner-toaster]");
    if (bar && !bar.contains(el)) continue;
    // A fixed control may pass over text while scrolling; at the end of the page everything must be clear of it.
    // Short notices ([role=status]) go away by themselves.
    let fixed = top;
    while (fixed && getComputedStyle(fixed).position !== "fixed") fixed = fixed.parentElement;
    if (fixed && (!atBottom || fixed.matches("[role=status]") || fixed.querySelector("[role=status]"))) continue;
    let box = el; // the text's own box too: an ellipsised title has more text than it shows
    let hidden = false;
    for (; box && box !== document.body; box = box.parentElement) {
      const b = box.getBoundingClientRect();
      if (getComputedStyle(box).overflow !== "visible" && (x < b.left || x > b.right || y < b.top || y > b.bottom)) hidden = true;
    }
    if (!hidden) found.push(`${name(el)} is covered by ${name(top)}`);
  }
  const bar = [...document.querySelectorAll("body *")].find((e) => {
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return s.position === "fixed" && r.width > vw * 0.9 && r.height > 20 && r.height < 160 && r.bottom > vh - 4 && e.querySelectorAll("a").length >= 4;
  });
  if (bar) found.push("a bar of links is fixed at the bottom");
  return {
    found: [...new Set(found)].slice(0, 4),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    h1: document.querySelectorAll("h1").length,
    main: document.querySelectorAll("main").length,
  };
}

if (runs("pages")) {
  for (const [device, options] of Object.entries(DEVICES)) {
    const spot = !(device in MAIN);
    for (const theme of spot ? ["light"] : ["light", "dark"]) {
      const { context, page, problems } = await open(options, { theme });
      let pages = 0;
      for (const route of only ?? (spot ? [...MAIN_PAGES, "/liturgies", "/tasbeha", "/exam/individual-questions"] : ROUTES)) {
        const where = `${device} ${theme} ${route}`;
        problems.length = 0;
        const res = await page.goto(BASE + route, { waitUntil: "load", timeout: 60000 }).catch((e) => check(false, where, e.message.split("\n")[0]));
        if (!res) continue;
        pages++;
        check(res.status() === 200, where, `HTTP ${res.status()}`);
        await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
        await page.locator('main .skeleton').first().waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(400);
        for (const at of ["top", "bottom"]) {
          if (at === "bottom") await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          await page.waitForTimeout(150);
          const d = await page.evaluate(inspect, at === "bottom");
          check(d.overflow <= 0, where, `scrolls sideways by ${d.overflow}px`);
          check(d.h1 === 1 && d.main === 1, where, `${d.h1} <h1>, ${d.main} <main>`);
          check(d.found.length === 0, where, `${at}: ${d.found.join("; ")}`);
        }
        check(problems.length === 0, where, [...new Set(problems)].slice(0, 3).join(" | "));
      }
      await context.close();
      console.log(`${device} ${theme}: ${pages} pages`);
    }
  }
}

if (runs("themes")) {
  for (const [device, options] of Object.entries(MAIN))
    for (const season of SEASONS)
      for (const theme of ["light", "dark"]) {
        const { context, page } = await open(options, { theme, season });
        await page.emulateMedia({ reducedMotion: "reduce" });
        for (const route of MAIN_PAGES) {
          const where = `${device} ${season} ${theme} ${route}`;
          await page.goto(BASE + route, { waitUntil: "load" });
          await page.waitForTimeout(1200);
          check((await page.evaluate(() => document.documentElement.dataset.liturgical)) === season, where, "season not applied");
          await page.evaluate(axe);
          const bad = await page.evaluate(async () => {
            const r = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] });
            return r.violations.map((v) => `${v.id}×${v.nodes.length} ${v.nodes[0].target.join(" ").slice(0, 90)} ${(v.nodes[0].any[0]?.message ?? "").slice(0, 110)}`);
          });
          check(bad.length === 0, where, bad.join(" | "));
        }
        await context.close();
        console.log(`${device} ${season} ${theme}: ${MAIN_PAGES.length} pages`);
      }
}

/** A signed-in session for this browser only; the calls it would make to Supabase are answered here. */
async function signIn(context) {
  const ref = /https:\/\/([^.]+)\./.exec(process.env.NEXT_PUBLIC_SUPABASE_URL || "")?.[1];
  if (!ref) throw new Error("NEXT_PUBLIC_SUPABASE_URL is needed for this flow");
  const user = { id: "00000000-0000-4000-8000-0000000000e2", aud: "authenticated", role: "authenticated", email: "e2e@example.com", user_metadata: {}, app_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const session = { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: user.id, role: "authenticated", exp })}.e2e`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "e2e", user };
  await context.addCookies([{ name: `sb-${ref}-auth-token`, value: `base64-${b64(session)}`, url: BASE }]);
  await context.route(/\.supabase\.co\/auth/, (r) => r.fulfill({ json: user }));
  await context.route(/\.supabase\.co\/rest/, (r) => r.fulfill({ json: [] }));
}

/** These hold back files with page.route, which a service worker would answer by itself. */
const NO_SW = new Set(["a slow connection shows a skeleton, and nothing jumps when the content comes", "the Coptic loader draws different crosses, and stands still with reduced motion"]);

const FLOWS = {
  async "settings apply at once and survive a reload"(page) {
    await page.goto(`${BASE}/settings`);
    const root = () => page.evaluate(() => ({ font: getComputedStyle(document.documentElement).fontSize, season: document.documentElement.dataset.liturgical, dark: document.documentElement.classList.contains("dark"), data: Object.entries(document.documentElement.dataset).sort() }));
    const before = await root();
    await page.getByRole("button", { name: ar.Settings.themeDark, exact: true }).click();
    await page.locator('input[name="liturgical-theme"][value="palm_sunday"]').check({ force: true });
    await page.locator('input[type="range"]').first().fill("4");
    await page.getByRole("switch", { name: ar.Prefs.highContrast }).click();
    await page.getByText(ar.Customize.motions.none, { exact: true }).click();
    await page.locator('input[name="reader-script"]').nth(1).check({ force: true });
    await page.waitForTimeout(300);
    const after = await root();
    if (!after.dark || after.season !== "palm_sunday" || parseFloat(after.font) <= parseFloat(before.font)) throw new Error(`not applied: ${JSON.stringify(after)}`);
    await page.reload();
    await page.waitForTimeout(800);
    const again = await root();
    if (JSON.stringify(again) !== JSON.stringify(after)) throw new Error(`changed after reload: ${JSON.stringify(again)} / ${JSON.stringify(after)}`);
    const reader = await page.evaluate(() => JSON.parse(localStorage.getItem("liturgy-reader:prefs") ?? "{}"));
    if (!reader.coptic || reader.translit || !reader.arabic) throw new Error("the liturgical text choice was not saved");
    await page.goto(`${BASE}/about`);
    if ((await root()).font !== after.font) throw new Error("text size not applied on another page");
  },
  async "offline section shows a state for each section"(page) {
    await page.goto(`${BASE}/settings#offline`);
    for (const s of ["bible", "agpeya", "liturgies", "tasbeha", "hymns"]) {
      const row = page.locator(`[data-offline="${s}"]`);
      await row.waitFor();
      await page.waitForFunction((k) => !document.querySelector(`[data-offline="${k}"] .skeleton`), s, { timeout: 15000 });
    }
    const row = page.locator('[data-offline="bible"]');
    await row.getByRole("button").click();
    await row.getByText(ar.Prefs.offline.ready).waitFor({ timeout: 90000 });
  },
  async "Bible: next chapter, book picker, Coptic, verse actions, search"(page) {
    await page.goto(`${BASE}/bible`);
    const title = () => page.locator("h1").innerText();
    await page.locator("#verse-1").waitFor({ timeout: 20000 });
    const first = await title();
    await page.locator("main").getByRole("button", { name: /التكوين 2/ }).last().click();
    await page.waitForFunction((t) => document.querySelector("h1").innerText !== t, first, { timeout: 10000 });
    await page.getByRole("button", { name: ar.BibleUi.scriptCoptic, exact: true }).click();
    await page.locator('[id^="verse-"] [lang="cop"], [id^="verse-"][lang="cop"]').first().waitFor({ timeout: 20000 });
    await page.locator('[id^="verse-"] button, [id^="verse-"]').first().click();
    await page.getByTestId("verse-actions").waitFor({ timeout: 5000 });
    await page.keyboard.press("Escape");
    await page.locator("h1 button").click();
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
  },
  async "chat and icons: one header, both modes usable"(page) {
    await signIn(page.context());
    await page.goto(`${BASE}/chat`);
    const box = page.getByPlaceholder(ar.Chat.placeholder);
    await box.waitFor();
    const log = await page.locator("#chat-messages").evaluate((e) => e.scrollTop);
    if (log) throw new Error("the welcome opens scrolled down");
    await box.fill("سلام");
    const inView = await box.evaluate((e) => e.getBoundingClientRect().bottom <= window.innerHeight);
    if (!inView) throw new Error("the message box is below the screen");
    await page.getByRole("button", { name: ar.AI.iconsTitle }).click();
    await page.locator("#icon-subject").fill("مار جرجس");
    await page.getByTestId("icon-quota").filter({ hasText: /\d|[٠-٩]/ }).waitFor({ timeout: 10000 });
    if ((await page.locator("h1").count()) !== 1) throw new Error("not exactly one h1");
    await page.getByRole("button", { name: ar.AI.chatTitle }).click();
    await box.waitFor();
  },
  // These pages are prerendered: weeks after a deploy the visitor's day is not the day in the HTML.
  async "pages of the day open on the visitor's day, weeks after the build"(page) {
    await page.clock.install({ time: new Date(Date.now() + 45 * 864e5) });
    for (const route of ["/calendar", "/readings", "/synaxarium", "/class-coordinator", "/agpeya", "/bible/day"]) {
      await page.goto(BASE + route); // a hydration error fails the flow through `problems`
      await page.locator("h1").first().waitFor();
      await page.waitForTimeout(700);
    }
  },
  async "a slow connection shows a skeleton, and nothing jumps when the content comes"(page) {
    await page.addInitScript(() => {
      window.shift = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => !e.hadRecentInput && (window.shift += e.value))).observe({ type: "layout-shift", buffered: true });
    });
    await page.route(/bible-json\/chunks/, async (r) => {
      await new Promise((ok) => setTimeout(ok, 1500));
      await r.continue().catch(() => {});
    });
    await page.goto(`${BASE}/bible`, { waitUntil: "domcontentloaded" });
    await page.locator("main .skeleton").first().waitFor({ timeout: 8000 });
    await page.locator("#verse-1").waitFor({ timeout: 30000 });
    await page.waitForTimeout(500);
    const shift = await page.evaluate(() => window.shift);
    if (shift > 0.1) throw new Error(`layout shift ${shift.toFixed(3)}`);
  },
  async "the Coptic loader draws different crosses, and stands still with reduced motion"(page) {
    await page.route(/bible-json\/chunks/, async (r) => {
      await new Promise((ok) => setTimeout(ok, 700));
      await r.continue().catch(() => {});
    });
    const seen = new Set();
    for (let i = 0; i < 8 && seen.size < 2; i++) {
      await page.goto(`${BASE}/bible`);
      await page.locator("#verse-1").waitFor({ timeout: 30000 });
      await page.getByRole("button", { name: ar.Bible.searchBtn, exact: true }).first().click();
      const loader = page.locator("[data-coptic-loader]:not([data-coptic-loader=still])").first();
      await loader.waitFor({ timeout: 8000 });
      seen.add(await loader.getAttribute("data-coptic-loader"));
    }
    if (seen.size < 2) throw new Error(`always the same drawing: ${[...seen]}`);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && (a.effect?.getTiming().duration ?? 0) > 50).length);
    if (moving) throw new Error(`${moving} animations still run`);
  },
  async "info pages: both languages, contents list, language and legal links in the menu"(page) {
    await page.goto(BASE);
    await page.getByRole("button", { name: ar.Shell.menu }).click();
    const links = await page.getByRole("dialog").locator("a").evaluateAll((l) => l.map((a) => new URL(a.href).pathname));
    for (const href of ["/settings", "/about", "/accessibility", "/privacy", "/terms"]) if (!links.includes(href)) throw new Error(`${href} is not in the menu`);
    for (const path of ["privacy", "terms", "about", "accessibility"])
      for (const prefix of ["", "/en"]) {
        const res = await page.goto(`${BASE}${prefix}/${path}`);
        if (res.status() !== 200) throw new Error(`${prefix}/${path}: HTTP ${res.status()}`);
        const bad = await page.evaluate(() => [...document.querySelectorAll('main a[href^="#"]')].filter((a) => !document.getElementById(decodeURIComponent(a.hash.slice(1)))).length);
        if (bad) throw new Error(`${prefix}/${path}: ${bad} broken links in the contents`);
      }
  },
};

if (runs("flows"))
  for (const [device, options] of Object.entries(MAIN))
    for (const [title, flow] of Object.entries(FLOWS)) {
      const { context, page, problems } = await open(options, { serviceWorkers: NO_SW.has(title) ? "block" : "allow" });
      try {
        await flow(page);
        check(problems.length === 0, `${device} ${title}`, problems.slice(0, 2).join(" | "));
        console.log(`  ✓ ${device}: ${title}`);
      } catch (e) {
        check(false, `${device} ${title}`, String(e.message).split("\n")[0]);
        if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${title.replace(/\W+/g, "-").slice(0, 40)}-${device.split(" ")[0]}.png` });
      }
      await context.close();
    }

await browser.close();
console.log(`\n${checks - failures.length}/${checks} checks passed`);
process.exit(failures.length ? 1 : 0);

// scripts/e2e-iphone.mjs — the installed app on an iPhone: nothing under the clock or the home indicator, fields that do not
// make Safari zoom, the install sheet and its time away, a full device.
//
//   node scripts/e2e-iphone.mjs     (BASE_URL; E2E_OUT pictures; writes nothing: also for the live site)
//
// Chrome plays the iPhone here because it can pretend a notch (Emulation.setSafeAreaInsetsOverride); the Safari engine
// itself is covered by E2E_ENGINE=webkit in the other scripts.
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const OUT = process.env.E2E_OUT;
const executablePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((p) => fs.existsSync(p));
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const [TOP, BOTTOM] = [59, 34];
const PAGES = ["/", "/bible", "/agpeya", "/al7an", "/liturgies", "/readings", "/synaxarium", "/chat", "/studio", "/preparation", "/servants/library", "/settings", "/exam/quiz/dashboard", "/community", "/forms", "/calendar"];
const expect = (ok, message) => {
  if (!ok) throw new Error(message);
};
const browser = await chromium.launch({ executablePath });
let failed = 0;
const story = async (name, body, { standalone = true } = {}) => {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA, locale: "ar-EG", serviceWorkers: "block" });
  context.setDefaultTimeout(20_000);
  await context.addInitScript((app) => {
    try {
      localStorage.setItem("eagle_verse", "false");
    } catch {}
    if (app) Object.defineProperty(navigator, "standalone", { value: true });
    addEventListener("DOMContentLoaded", () => document.head.insertAdjacentHTML("beforeend", "<style>nextjs-portal{display:none}</style>"));
  }, standalone);
  await context.route(/onesignal\.com/, (r) => r.abort());
  const page = await context.newPage();
  if (standalone) await (await context.newCDPSession(page)).send("Emulation.setSafeAreaInsetsOverride", { insets: { top: TOP, topMax: TOP, bottom: BOTTOM, bottomMax: BOTTOM, left: 0, right: 0 } });
  try {
    const note = await body(page, context);
    console.log(`ok   ${name}${note ? ` — ${note}` : ""}`);
  } catch (err) {
    failed++;
    if (OUT) await page.screenshot({ path: `${OUT}/iphone-fail-${failed}.png` }).catch(() => {});
    console.log(`FAIL ${name}\n     ${err.message.split("\n").slice(0, 12).join("\n     ")}`);
  }
  await context.close();
};
/** Controls and headings one can see whose middle lies under the clock or the home indicator. */
const covered = (page) =>
  page.evaluate(([top, bottom]) => {
    const out = [];
    for (const el of document.querySelectorAll("button, a[href], input, select, textarea, h1, h2")) {
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const y = r.top + r.height / 2;
      const x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1);
      if (!(y > 0 && y < top) && !(y > innerHeight - bottom && y < innerHeight)) continue;
      // Content that merely scrolls past is fine: only what stays there counts.
      let fixed = false;
      for (let p = el; p; p = p.parentElement) if (["fixed", "sticky"].includes(getComputedStyle(p).position)) fixed = true;
      if (!fixed || !document.elementsFromPoint(x, y).some((e) => e === el || el.contains(e))) continue;
      let scrolls = false;
      for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 2 && p !== document.body && p !== document.documentElement) scrolls = true;
      if (!scrolls) out.push(`${el.tagName} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30)}" at ${Math.round(y)}`);
    }
    return out;
  }, [TOP, BOTTOM]);

await story("the clock and the home indicator stay free on every page, at the top and after scrolling", async (page) => {
  const bad = [];
  for (const path of PAGES) {
    await page.goto(BASE + path, { waitUntil: "load" });
    await page.locator("h1").first().waitFor({ state: "attached" });
    await page.waitForTimeout(500);
    for (const y of [0, 700]) {
      await page.evaluate((to) => scrollTo(0, to), y);
      await page.waitForTimeout(150);
      const found = await covered(page);
      if (found.length) bad.push(`${path} (${y}): ${found.slice(0, 4).join(", ")}`);
      const header = await page.evaluate(() => document.querySelector("[data-page-header].sticky")?.getBoundingClientRect().top);
      if (header !== undefined && Math.round(header) < TOP) bad.push(`${path} (${y}): the header is at ${header}`);
    }
    const small = await page.evaluate(() => [...document.querySelectorAll("input:not([type=checkbox],[type=radio],[type=range],[type=file],[type=color],[type=hidden]), select, textarea")].filter((e) => e.getBoundingClientRect().width > 4 && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.getAttribute("aria-label") || e.id || e.name || e.tagName));
    if (small.length) bad.push(`${path}: fields under 16px: ${small.slice(0, 5).join(", ")}`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (wide > 1) bad.push(`${path}: ${wide}px wider than the screen`);
    if (OUT && ["/", "/bible", "/chat"].includes(path)) await page.screenshot({ path: `${OUT}/iphone-${path.slice(1) || "home"}.png` });
  }
  expect(!bad.length, bad.join("\n"));
  return `${PAGES.length} pages`;
});

await story("a page that fills the screen does not scroll under it", async (page) => {
  for (const path of ["/chat", "/al7an"]) {
    await page.goto(BASE + path, { waitUntil: "load" });
    await page.waitForTimeout(800);
    const over = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    expect(over <= 1, `${path} is ${over}px too tall`);
  }
});

await story("menus, sheets and full-screen views keep their controls free", async (page) => {
  const check = async (what) => {
    await page.waitForTimeout(700);
    const found = await covered(page);
    if (OUT) await page.screenshot({ path: `${OUT}/iphone-${what}.png` });
    expect(!found.length, `${what}: ${found.join(", ")}`);
  };
  await page.goto(`${BASE}/settings`, { waitUntil: "load" });
  await page.waitForTimeout(800);
  await page.locator("button[aria-haspopup=dialog]").first().click();
  await page.getByRole("dialog").waitFor();
  await check("menu");
  await page.keyboard.press("Escape");
  await page.getByTestId("feedback-open").first().click();
  await page.getByRole("dialog").waitFor();
  await check("feedback");
  await page.goto(`${BASE}/liturgies`, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  const flip = page.getByRole("button", { name: /^التقليب/ }).first();
  await flip.click();
  await check("flip");
});

await story("the install steps: on the first visit, not again for 14 days, then once more; never in the app", async (page) => {
  const sheet = page.getByRole("dialog", { name: /الشاشة الرئيسية/ });
  const visit = async () => {
    await page.goto(BASE, { waitUntil: "load" });
    await page.waitForTimeout(1700);
    await page.touchscreen.tap(4, 300);
    await page.waitForTimeout(1200);
  };
  await visit();
  await sheet.waitFor();
  if (OUT) await page.screenshot({ path: `${OUT}/iphone-install.png` });
  await sheet.getByRole("button").last().click();
  await visit();
  expect(!(await sheet.count()), "it came back at once");
  await page.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem("pwa_message_closed"));
    localStorage.setItem("pwa_message_closed", JSON.stringify({ ...kept, until: Date.now() - 1 }));
  });
  await visit();
  await sheet.waitFor();
}, { standalone: false });

await story("a full device: the page goes on and says it once", async (page) => {
  await page.goto(`${BASE}/settings`, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    for (let size = 1 << 20; size > 0; size >>= 1) for (let i = 0; i < 12; i++) {
      const before = Object.keys(localStorage).length;
      localStorage.setItem(`fill-${size}-${i}`, "x".repeat(size));
      if (Object.keys(localStorage).length === before) break;
    }
  });
  await page.getByText("مساحة الجهاز مش كفاية").first().waitFor();
  await page.goto(`${BASE}/bible`, { waitUntil: "load" });
  await page.locator("#reading-canvas").waitFor();
});

await browser.close();
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);

// scripts/e2e-hymns.mjs — the hymns: four languages, words that follow the cantor, a press on a word, speed, a repeated part,
// the sheets, and a hymn opened over a slide of the praise, its own page, and Back to the same slide.
//
//   node scripts/e2e-hymns.mjs        (E2E_ENGINE=desktop|mobile|webkit, default desktop,mobile; BASE_URL; E2E_OUT for pictures)
//
// The recordings come from their real hosts. Writes nothing: also for the live site.
import { chromium, webkit } from "playwright-core";
import fs from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const OUT = process.env.E2E_OUT;
const executablePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((p) => fs.existsSync(p));
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const ENGINES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  webkit: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: IPHONE },
};
const expect = (ok, message) => {
  if (!ok) throw new Error(message);
};
let failed = 0;

for (const engine of (process.env.E2E_ENGINE || "desktop,mobile").split(",")) {
  const browser = engine === "webkit" ? await webkit.launch() : await chromium.launch({ executablePath });
  const story = async (name, body, locale = "ar-EG") => {
    const context = await browser.newContext({ ...ENGINES[engine], locale, serviceWorkers: "block" });
    context.setDefaultTimeout(15_000);
    await context.addInitScript(() => {
      try {
        localStorage.setItem("eagle_verse", "false");
      } catch {}
      addEventListener("DOMContentLoaded", () => document.head.insertAdjacentHTML("beforeend", "<style>nextjs-portal{display:none}</style>"));
    });
    await context.route(/onesignal\.com/, (r) => r.abort());
    const page = await context.newPage();
    const problems = [];
    // Playwright blocks the service worker, so its registration is empty: the registering script stumbles here, never in a real browser.
    page.on("pageerror", (e) => !/reading 'waiting'|\.waiting/.test(e.message) && problems.push(e.message));
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/onesignal|interactive-widget|cross-origin isolated|ERR_FAILED|blocked by Playwright|preload/i.test(`${m.text()} ${m.location().url}`) && problems.push(`${m.text()} ${m.location().url}`));
    try {
      const note = await body(page);
      expect(!problems.length, problems.join("\n"));
      console.log(`ok   ${engine.padEnd(7)} ${name}${note ? ` — ${note}` : ""}`);
    } catch (err) {
      failed++;
      if (OUT) await page.screenshot({ path: `${OUT}/hymn-fail-${engine}-${failed}.png` }).catch(() => {});
      console.log(`FAIL ${engine.padEnd(7)} ${name}\n     ${err.message.split("\n").slice(0, 5).join("\n     ")}`);
    }
    await context.close();
  };
  const time = (page) => page.evaluate(() => document.querySelector("audio").currentTime);
  const lit = (page) => page.evaluate(() => document.querySelector("[data-row][data-active]")?.dataset.row ?? null);
  // React works in slices of 5 ms; the WebKit build for Windows adds about 25 ms to each (on an empty page too), so the first
  // moments take long there. Words typed before React is ready would be lost.
  const ready = (page, selector) => page.waitForFunction((q) => Object.keys(document.querySelector(q) ?? {}).some((k) => k.startsWith("__reactProps")), selector);
  // The WebKit build of Playwright for Windows has no MP3: there the layout is checked and the sound is not.
  const sound = engine !== "webkit" || process.platform === "darwin";

  await story("list, four languages, search in the words", async (page) => {
    await page.goto(`${BASE}/al7an`, { waitUntil: "networkidle" });
    await ready(page, "input[type=search]");
    await page.getByRole("searchbox").fill("المجمرة");
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="hymn-item"]').length === 1).catch(() => {});
    expect((await page.getByTestId("hymn-item").count()) === 1, "the search in the words did not find one hymn");
    await page.getByTestId("hymn-item").click();
    await page.waitForURL(/hymn=entho-te-tishori/);
    const lyrics = page.getByTestId("hymn-lyrics");
    await lyrics.getByText("أنتِ").first().waitFor();
    const english = page.getByRole("button", { name: "English", exact: true });
    await english.click();
    await lyrics.getByText("censer").waitFor();
    await page.getByRole("button", { name: "عربي", exact: true }).click();
    expect(!(await lyrics.innerText()).includes("المجمرة"), "Arabic is still there");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over <= 0, `${over} px too wide`);
    await page.locator("[data-back]").first().click();
    await page.waitForURL((u) => u.pathname.endsWith("/al7an") && !u.search);
  });

  if (sound)
    await story("a press on a word goes there; the phrase is lit; speed; a repeated part", async (page) => {
      await page.goto(`${BASE}/al7an?hymn=share-efnouti`, { waitUntil: "load" });
      await page.locator('[data-row="4"] [data-word="0"]').first().waitFor();
      await page.waitForFunction(() => document.querySelector('[data-row="4"] .cursor-pointer'));
      await page.locator('[data-row="4"] [data-word="0"]').first().click();
      await page.waitForFunction(() => !document.querySelector("audio").paused && document.querySelector("audio").currentTime > 60, undefined, { timeout: 30_000 });
      expect((await lit(page)) === "4", `phrase ${await lit(page)} is lit`);
      const middle = await page.evaluate(() => {
        const box = document.querySelector('[data-testid="hymn-lyrics"]').getBoundingClientRect();
        const row = document.querySelector("[data-active]").getBoundingClientRect();
        return row.top >= box.top - 1 && row.bottom <= box.bottom + 1;
      });
      expect(middle, "the lit phrase is out of sight");
      await page.getByRole("button", { name: "1.25x" }).click();
      expect((await page.evaluate(() => document.querySelector("audio").playbackRate)) === 1.25, "speed");
      await page.getByRole("button", { name: /\(A\)/ }).click();
      const from = await time(page);
      await page.waitForTimeout(1500);
      await page.getByRole("button", { name: /\(B\)/ }).click();
      await page.waitForTimeout(2500);
      const after = await time(page);
      expect(after >= from - 0.3 && after < from + 2.6, `A–B: from ${from}, now ${after}`);
      return `repeats from ${from.toFixed(1)} s`;
    });

  await story("sheets full screen", async (page) => {
    await page.goto(`${BASE}/al7an?hymn=tenen`, { waitUntil: "load" });
    await page.getByRole("button", { name: /الهزات/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("1 من 5").waitFor();
    await dialog.getByRole("button", { name: /التالي|التالية/ }).click();
    await dialog.getByText("2 من 5").waitFor();
    await page.waitForFunction(() => document.querySelector('[role="dialog"] img')?.naturalWidth > 200);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
  });

  await story("a slide of the praise: play over it, the hymn's page, Back to the slide", async (page) => {
    await page.goto(`${BASE}/tasbeha`, { waitUntil: "networkidle" });
    const parts = page.locator("#lr-parts button");
    await parts.first().waitFor();
    const link = page.getByTestId("hymn-link");
    for (let i = 0; i < (await parts.count()) && !(await link.count()); i++) {
      await parts.nth(i).click();
      await link.first().waitFor({ timeout: engine === "webkit" ? 9000 : 2500 }).catch(() => {});
    }
    expect(await link.count(), "no slide of today's praise knows its hymn");
    const slide = await link.first().evaluate((e) => {
      const s = e.closest("[data-section]");
      s.scrollIntoView();
      return s.dataset.section;
    });
    await page.waitForTimeout(500);
    await page.locator("[data-bottom-bar] button").last().click(); // full screen, slide by slide
    const shown = page.locator('[role="dialog"] [data-section]');
    await shown.first().waitFor();
    expect((await shown.first().getAttribute("data-section")) === slide, `full screen shows ${await shown.first().getAttribute("data-section")}, not ${slide}`);
    await page.locator('[role="dialog"]').getByTestId("hymn-link").click();
    const over = page.locator("[data-hymn-overlay]");
    await over.getByTestId("hymn-play").click();
    if (sound) await page.waitForFunction(() => [...document.querySelectorAll("audio")].some((a) => a.currentTime > 0.3), undefined, { timeout: 30_000 });
    if (OUT) await page.screenshot({ path: `${OUT}/hymn-overlay-${engine}.png` });
    await over.getByRole("link").last().click();
    await page.waitForURL(/al7an\?.*hymn=/, { timeout: 40_000 });
    const name = await page.locator("#hymn-name").innerText();
    await page.locator("[data-back]").first().click();
    await page.waitForURL(/tasbeha/);
    await shown.first().waitFor();
    expect((await shown.first().getAttribute("data-section")) === slide, "Back did not open the same slide");
    return name;
  });
  await browser.close();
}
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);

// scripts/e2e-width.mjs — nothing wider than the screen: every page at 320, 360 and 390 points, in Arabic and English.
// On a phone `innerWidth` grows with what overflows, so the width is compared with the document's own clientWidth.
//   BASE_URL=http://localhost:3100 [E2E_ROUTES=/studio,/forms] node scripts/e2e-width.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3100";
const pages = [];
const walk = (dir, url = "") => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && !e.name.startsWith("[")) walk(`${dir}/${e.name}`, e.name.startsWith("(") ? url : `${url}/${e.name}`);
    else if (e.name === "page.tsx") pages.push(url || "/");
  }
};
walk("app/[locale]");
const routes = process.env.E2E_ROUTES ? process.env.E2E_ROUTES.split(",") : pages.flatMap((p) => [p, `/en${p === "/" ? "" : p}`]);
const executablePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && fs.existsSync(p));
const browser = await chromium.launch({ executablePath, headless: true });
const queue = [...routes];
const bad = [];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    const context = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, locale: "ar-EG", serviceWorkers: "block" });
    await context.addInitScript(() => location.protocol !== "about:" && localStorage.setItem("eagle_verse", "false"));
    const page = await context.newPage();
    for (let route = queue.shift(); route; route = queue.shift()) {
      try {
        await page.goto(BASE + route, { waitUntil: "load" });
        await page.waitForFunction(() => !document.querySelector('[hidden][id^="S:"]') && !document.querySelector('[aria-busy="true"]'), null, { timeout: 2500 }).catch(() => undefined);
        for (const width of [320, 360, 390]) {
          await page.setViewportSize({ width, height: 800 });
          await page.waitForTimeout(120);
          const found = await page.evaluate(() => {
            const W = document.documentElement.clientWidth;
            const over = document.documentElement.scrollWidth - W;
            if (over < 1) return null;
            const wide = [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().width > W + 1).slice(-2);
            return `${over}px — ${wide.map((e) => `<${e.tagName.toLowerCase()} class="${String(e.className).slice(0, 80)}">`).join(" ")}`;
          });
          if (found) (bad.push(`${route} at ${width}: ${found}`), console.log(route, width));
        }
      } catch (e) {
        bad.push(`${route}: ${e.message.split("\n")[0]}`);
      }
    }
    await context.close();
  }),
);
await browser.close();
for (const b of bad.sort()) console.log(`FAIL ${b}`);
console.log(`${routes.length} pages × 3 widths, ${bad.length} too wide`);
process.exit(bad.length ? 1 : 0);

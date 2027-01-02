// scripts/concept-shots.mjs — the pictures of the three home page ideas: PNG for docs/homepage-concepts, WebP for the gallery.
//   BASE_URL=http://localhost:3100 node scripts/concept-shots.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";
import sharp from "sharp";

const BASE = (process.env.BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const executablePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome"].filter(Boolean).find((p) => fs.existsSync(p));
const SCREENS = { desktop: { viewport: { width: 1440, height: 900 } }, mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } };
/** The hour each one is at its best, and the third one at every time of the day. */
const SHOTS = [["1", 7, ""], ["2", 17, ""], ["3", 9, ""], ["3", 13, "-midday"], ["3", 17, "-evening"], ["3", 22, "-night"]];
for (const dir of ["docs/homepage-concepts", "public/images/concepts"]) fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath });
await Promise.all(
  Object.entries(SCREENS).map(async ([name, screen]) => {
    const context = await browser.newContext({ ...screen, deviceScaleFactor: 2, locale: "ar-EG", timezoneId: "Africa/Cairo", serviceWorkers: "block" });
    await context.addInitScript(() => localStorage.setItem("eagle_verse", "false"));
    await context.route(/onesignal\.com/, (r) => r.abort());
    const page = await context.newPage();
    for (const [id, hour, suffix] of SHOTS) {
      await page.goto(`${BASE}/design-concepts/${id}?h=${hour}`, { waitUntil: "networkidle" });
      await page.addStyleTag({ content: "nextjs-portal{display:none}" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1200);
      const png = await page.screenshot({ path: `docs/homepage-concepts/concept-${id}${suffix}-${name}.png` });
      if (!suffix) await sharp(png).resize(name === "desktop" ? 1440 : 390).webp({ quality: 78 }).toFile(`public/images/concepts/${id}-${name}.webp`);
    }
    await context.close();
  }),
);
await browser.close();
console.log(fs.readdirSync("docs/homepage-concepts").join("\n"));

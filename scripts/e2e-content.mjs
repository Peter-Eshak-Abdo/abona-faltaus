// scripts/e2e-content.mjs — the prayers and readings of the key days of the year, and the verse picture, in a browser.
//
//   BASE_URL=http://localhost:3100 [E2E_VIEWPORT=laptop|android] [E2E_OUT=dir] node scripts/e2e-content.mjs
//
// Production server expected. No account and no Supabase needed.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = (process.env.BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const OUT = process.env.E2E_OUT;
const VIEWS = {
  laptop: { viewport: { width: 1366, height: 860 } },
  android: { viewport: { width: 360, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
};
const names = process.env.E2E_VIEWPORT ? [process.env.E2E_VIEWPORT] : Object.keys(VIEWS);
const executablePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));
const messages = JSON.parse(fs.readFileSync("messages/ar.json", "utf8"));
const R = messages.Reader;
const V = messages.VerseCard;
setTimeout(() => (console.error("timeout"), process.exit(2)), 240_000).unref();

// date, day, first service of the Mass book, services it must hold, services it must not hold, praise book (first, or null in Holy Week)
const EVE = "رفع بخور عشية", MATINS = "رفع بخور باكر", HOURS = "صلوات الأجبية قبل القداس", WATER = "صلاة اللقان", PRAISE = "تسبحة عشية", MIDNIGHT = "تسبحة نصف الليل";
const DAYS = [
  ["2026-09-11", "النيروز", EVE, [HOURS], [], PRAISE],
  ["2026-09-27", "الصليب", EVE, ["الدورة"], [], PRAISE],
  ["2026-10-14", "السنوي", EVE, [HOURS], [], PRAISE],
  ["2026-12-20", "كيهك", EVE, [HOURS], [], PRAISE],
  ["2027-01-06", "برمون", EVE, [HOURS], [], PRAISE],
  ["2027-01-07", "الميلاد", EVE, [], [HOURS], PRAISE],
  ["2027-01-14", "الختان", EVE, [HOURS], [], PRAISE],
  ["2027-01-19", "الغطاس", EVE, [WATER], [], PRAISE],
  ["2027-01-21", "قانا", EVE, [HOURS], [], PRAISE],
  ["2027-02-15", "الهيكل", EVE, [HOURS], [], PRAISE],
  ["2027-02-23", "نينوى", MATINS, [HOURS], [EVE], MIDNIGHT],
  ["2027-03-07", "الرفاع", EVE, [HOURS], [], PRAISE],
  ["2027-03-10", "الكبير", MATINS, [HOURS], [EVE], MIDNIGHT],
  ["2027-03-14", "الكنوز", EVE, [HOURS], [], PRAISE],
  ["2027-04-07", "البشارة", EVE, [HOURS], [], PRAISE],
  ["2027-04-24", "لعازر", EVE, [HOURS], [], PRAISE],
  ["2027-04-25", "الشعانين", PRAISE, [HOURS], [], PRAISE],
  ["2027-04-27", "البصخة", "يوم الثلاثاء", [], [HOURS], null],
  ["2027-04-30", "الجمعة العظيمة", null, [], [HOURS], null],
  ["2027-05-01", "سبت الفرح", MIDNIGHT, [], [HOURS], MIDNIGHT],
  ["2027-05-02", "القيامة", MATINS, [EVE], [HOURS], MIDNIGHT],
  ["2027-05-12", "الخماسين", EVE, [HOURS], [], PRAISE],
  ["2027-06-10", "الصعود", EVE, [HOURS], [], PRAISE],
  ["2027-06-20", "العنصرة", EVE, [HOURS, "صلاة السجدة"], [], PRAISE],
  ["2027-07-12", "الرسل", EVE, [WATER], [], PRAISE],
  ["2027-08-10", "العذراء", EVE, [HOURS], [], PRAISE],
];
// The days whose readings are of another shape: the hours of the Pascha, the prophecies of Lent, a feast, a common day.
const READINGS = [
  ["2027-04-27", (t) => t.includes(messages.ReadingsUi.holyWeekHours)],
  ["2027-04-30", (t) => t.includes(messages.ReadingsUi.holyWeekHours)],
  ["2027-03-10", (t) => t.includes(messages.ReadingsUi.prophecy)],
  ["2027-05-02", (t) => t.includes(messages.ReadingsUi.divineLiturgyReadings)],
  ["2026-10-14", (t) => t.includes(messages.ReadingsUi.divineLiturgyReadings)],
];

const browser = await chromium.launch({ executablePath });
const results = [];

async function suite(view) {
  const check = (what, ok, detail = "") => {
    results.push(ok);
    if (!ok || !process.env.E2E_QUIET) console.log(`${ok ? "PASS" : "FAIL"} [${view}] ${what}${detail && !ok ? ` — ${detail}` : ""}`);
  };
  const errors = [];
  const open = async () => {
    const context = await browser.newContext({ ...VIEWS[view], locale: "ar-EG", serviceWorkers: "block" });
    const page = await context.newPage();
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/_vercel|onesignal|Service Worker registration blocked|multiple readback/i.test(m.text()) && errors.push(`${new URL(page.url()).pathname}${new URL(page.url()).search}: ${m.text()}`));
    // Blocking the worker leaves its library without a registration.
    page.on("pageerror", (e) => !/reading 'waiting'/.test(e.message) && errors.push(`${page.url()}: ${e.message}`));
    return page;
  };
  const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

  const books = async (list) => {
    const page = await open();
    for (const [date, name, first, must, never, praise] of list) {
      await page.goto(`${BASE}/liturgies?date=${date}`);
      const parts = page.locator("#lr-parts button");
      await parts.first().waitFor();
      const titles = (await parts.locator("span.block:first-child").allInnerTexts()).map((x) => x.trim());
      await page.locator("#lr-main h2").first().waitFor();
      const heading = await page.locator("h1").first().innerText();
      const text = await page.locator("#lr-main").innerText();
      const ok = heading.includes(name) && (!first || titles[0] === first) && must.every((x) => titles.includes(x)) && !never.some((x) => titles.includes(x)) && text.length > 400;
      check(`${date} ${name}: the Mass book`, ok, `${heading} | ${titles.join(" + ")}`);
      if (await wide(page)) check(`${date} ${name}: fits the screen`, false);

      await page.goto(`${BASE}/tasbeha?date=${date}`);
      if (praise === null) {
        await page.getByText(R.noPraiseInPascha).waitFor({ timeout: 15000 }).catch(() => undefined);
        check(`${date} ${name}: no praise, the hours take its place`, await page.getByText(R.noPraiseInPascha).isVisible());
      } else {
        await parts.first().waitFor();
        await page.locator("#lr-main h2").first().waitFor();
        const own = (await parts.locator("span.block:first-child").allInnerTexts()).map((x) => x.trim());
        check(`${date} ${name}: the praise book`, own[0] === praise && (await page.locator("#lr-main").innerText()).length > 400, own.join(" + "));
      }
    }
    await page.context().close();
  };

  const readings = async () => {
    for (const [date, right] of READINGS) {
      const page = await open();
      await page.clock.setFixedTime(new Date(`${date}T09:00:00Z`));
      await page.goto(`${BASE}/readings`);
      const list = page.getByRole("tabpanel").first();
      await list.waitFor();
      const text = await list.innerText();
      check(`${date}: the readings`, right(text) && text.length > 1500, `${text.length} characters: ${text.slice(0, 120)}`);
      check(`${date}: the readings fit the screen`, !(await wide(page)));
      if (OUT) await page.screenshot({ path: path.join(OUT, `${view}-readings-${date}.png`) });
      await page.context().close();
    }
  };

  const picture = async () => {
    const page = await open();
    const shapes = { square: [1080, 1080], portrait: [1080, 1350], story: [1080, 1920] };
    const looks = async (where) => {
      const canvas = page.getByTestId("verse-card");
      await canvas.waitFor();
      for (const look of ["manuscript", "dome", "curtain"]) {
        await page.getByRole("button", { name: V.looks[look], exact: true }).or(page.getByRole("tab", { name: V.looks[look], exact: true })).click();
        for (const [shape, size] of Object.entries(shapes)) {
          await page.getByRole("button", { name: V.shapes[shape], exact: true }).or(page.getByRole("tab", { name: V.shapes[shape], exact: true })).click();
          await page.waitForFunction(([w, h]) => { const c = document.querySelector('[data-testid="verse-card"]'); return c?.width === w && c?.height === h && c?.dataset.state === "ready"; }, size, { timeout: 8000 }).catch(() => undefined);
          // The logo: the top left corner holds many colours, the top right one only the background's.
          const drawn = await canvas.evaluate((c) => {
            const colours = (x) => {
              const { data } = c.getContext("2d").getImageData(x, c.height === 1920 ? 160 : 86, 170, 170);
              const seen = new Set();
              for (let i = 0; i < data.length; i += 16) seen.add(`${data[i] >> 5},${data[i + 1] >> 5},${data[i + 2] >> 5}`);
              return seen.size;
            };
            return { w: c.width, h: c.height, left: colours(88), right: colours(c.width - 258) };
          });
          check(`${where}: ${look} ${shape}, logo at the top left`, drawn.w === size[0] && drawn.h === size[1] && drawn.left > drawn.right + 8, JSON.stringify(drawn));
          if (OUT) fs.writeFileSync(path.join(OUT, `${view}-card-${where}-${look}-${shape}.png`), Buffer.from((await canvas.evaluate((c) => c.toDataURL())).split(",")[1], "base64"));
        }
      }
      const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: V.save }).click()]);
      check(`${where}: the picture is saved`, file.suggestedFilename() === "verse.png");
    };
    await page.goto(`${BASE}/daily-verse`);
    await page.getByRole("button", { name: messages.DailyVerse.picture, exact: true }).click();
    await looks("daily");
    await page.context().close();
  };

  const half = Math.ceil(DAYS.length / 2);
  const run = (name, job) => job().catch((e) => check(name, false, e.message.split("\n").slice(0, 3).join(" ")));
  await Promise.all([run("books 1", () => books(DAYS.slice(0, half))), run("books 2", () => books(DAYS.slice(half))), run("readings", readings), run("picture", picture)]);
  check("no console or page errors", errors.length === 0, [...new Set(errors)].slice(0, 5).join(" | ").slice(0, 700));
}

for (const view of names) await suite(view);
await browser.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);

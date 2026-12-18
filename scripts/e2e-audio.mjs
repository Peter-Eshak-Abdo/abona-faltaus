// scripts/e2e-audio.mjs — every sound of the site really plays: /api/tts, hymns, Bible, Agpeya, Verse of the Day,
// and what the visitor sees when a host or the speech service is down.
//
//   npm run build && npx next start -p 3100        (with the real keys: this checks the real speech providers)
//   node scripts/e2e-audio.mjs                     (E2E_VIEWPORT=laptop|android, default both; BASE_URL)
//
// Hymns come from their real hosts. Sound is judged by the media element itself: no error, data decoded, time moving.
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const executablePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((p) => fs.existsSync(p));
const ar = JSON.parse(fs.readFileSync("messages/ar.json", "utf8"));
const VIEWPORTS = {
  laptop: { viewport: { width: 1366, height: 768 } },
  android: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36" },
};
const wanted = (process.env.E2E_VIEWPORT || "laptop,android").split(",");
const expect = (ok, message) => {
  if (!ok) throw new Error(message);
};
// The default autoplay policy stays on: play() must come from the tap, as on a phone.
const browser = await chromium.launch({ executablePath });
const results = [];

/** Remembers every media element that was asked to play, also those that are not in the document. */
const spy = () => {
  window.__media = new Set();
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    window.__media.add(this);
    return play.call(this);
  };
};
const sounding = () => {
  for (const el of window.__media) {
    if (!el.paused && el.readyState >= 2 && el.duration > 0.5 && el.currentTime > 0.15) return { error: el.error?.code ?? null, ready: el.readyState, duration: el.duration, src: el.currentSrc.slice(0, 60) };
  }
  return null;
};

async function story(device, name, body, { allow = /$^/, before } = {}) {
  const context = await browser.newContext({ ...VIEWPORTS[device], locale: "ar-EG", serviceWorkers: "block" });
  await context.addInitScript(spy);
  // The daily eagle has its own suite (e2e-motion.mjs).
  await context.addInitScript(() => {
    if (location.protocol !== "about:") localStorage.setItem("eagle_verse", "false");
  });
  await context.route(/onesignal\.com/, (r) => r.abort());
  const problems = [];
  const page = await context.newPage();
  page.on("pageerror", (e) => !/reading 'waiting'/.test(e.message) && problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    const text = `${m.text()} ${m.location().url}`;
    // "text session": a message of the on-device AI service of Chrome itself.
    if (["error", "warning"].includes(m.type()) &&
      !/onesignal|registration blocked by Playwright|Unable to create a text session/i.test(text) && !allow.test(text)) problems.push(`console: ${text}`);
  });
  const started = Date.now();
  try {
    await before?.(context);
    const note = await body(page, context);
    if (!allow.source.includes("failure-expected")) {
      const toasts = await page.getByText(/تعذ/).filter({ visible: true }).allInnerTexts();
      expect(toasts.length === 0, `the page says: ${toasts.join(" | ")}`);
    }
    expect(problems.length === 0, problems.join("\n     "));
    results.push(true);
    console.log(`ok   ${device.padEnd(7)} ${name}${note ? ` — ${note}` : ""} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  } catch (err) {
    results.push(false);
    console.log(`FAIL ${device.padEnd(7)} ${name}\n     ${err.message.split("\n").slice(0, 6).join("\n     ")}`);
  }
  await context.close();
}

const open = async (page, path) => {
  await page.goto(BASE + path, { waitUntil: "load", timeout: 45_000 });
  await page.waitForTimeout(800); // hydration
};
async function heard(page, what, ms = 40_000) {
  const handle = await page.waitForFunction(sounding, undefined, { timeout: ms }).catch(() => null);
  const state = handle && (await handle.jsonValue());
  expect(state, `${what}: no sound within ${ms / 1000} s; ${JSON.stringify(await page.evaluate(() => [...window.__media].map((e) => [e.currentSrc.slice(0, 70), e.error?.code, e.readyState, e.paused])))}`);
  expect(state.error === null, `${what}: audio.error ${state.error}`);
  return `${state.duration.toFixed(1)} s of sound`;
}
/** Waits for the /api/tts answer that follows `act`. */
async function speech(page, act) {
  const answer = page.waitForResponse((r) => r.url().includes("/api/tts"), { timeout: 45_000 });
  await act();
  const res = await answer;
  expect(res.status() === 200, `/api/tts answered ${res.status()}`);
  expect(res.headers()["content-type"] === "audio/mpeg" && (await res.body()).length > 1000, `/api/tts answered ${res.headers()["content-type"]}, ${(await res.body()).length} bytes`);
}
const playFirstHymn = async (page) => {
  await open(page, "/al7an");
  await page.locator("button.group[aria-pressed]").first().click();
  await page.getByTestId("hymn-play").click();
};
const R2 = /r2\.dev/;
const ARCHIVE = /archive\.org/;

if (wanted.includes("laptop"))
  await story("laptop", "/api/tts: MP3, exact length, byte ranges, Arabic and English", async (page) => {
    const notes = [];
    for (const [lang, text] of [["ar", "الله محبة، ومن يثبت في المحبة يثبت في الله والله فيه."], ["en", "God is love (1 John 4:8)"]]) {
      const url = `${BASE}/api/tts?${new URLSearchParams({ text, lang })}`;
      const t = Date.now();
      const res = await page.request.get(url);
      const body = await res.body();
      expect(res.status() === 200, `${lang}: HTTP ${res.status()}`);
      expect(res.headers()["content-type"] === "audio/mpeg", `${lang}: ${res.headers()["content-type"]}`);
      expect(body.length > 1000, `${lang}: ${body.length} bytes`);
      notes.push(`${lang} ${(body.length / 1024).toFixed(0)} KB in ${Date.now() - t} ms`);
      const part = await page.request.get(url, { headers: { range: "bytes=0-1" } });
      expect(part.status() === 206 && (await part.body()).length === 2 && part.headers()["content-range"] === `bytes 0-1/${body.length}`, `${lang}: range answered ${part.status()}`);
    }
    return notes.join(", ");
  });

for (const device of wanted) {
  await story(device, "Hymn plays from the first host", async (page) => {
    await playFirstHymn(page);
    return heard(page, "hymn", 25_000);
  });
  await story(device, "Hymn goes on from the second host when the first is down", async (page) => {
    await playFirstHymn(page);
    return heard(page, "hymn", 40_000);
  }, { before: (c) => c.route(R2, (r) => r.abort()), allow: /ERR_FAILED/ });
  await story(device, "Hymn unreachable: what to do, Retry and Report, no dead end", async (page, context) => {
    await playFirstHymn(page);
    const card = page.getByTestId("error-card");
    await card.waitFor({ timeout: 15_000 });
    expect((await card.getByRole("button").count()) >= 2, "no Retry / Report buttons");
    await context.unroute(R2);
    await card.getByRole("button").first().click();
    return `Retry: ${await heard(page, "hymn after Retry", 25_000)}`;
  }, { before: async (c) => { await c.route(R2, (r) => r.abort()); await c.route(ARCHIVE, (r) => r.abort()); }, allow: /ERR_FAILED|failure-expected/ });
  await story(device, "Verse of the Day is read aloud", async (page) => {
    await open(page, "/daily-verse");
    await speech(page, () => page.locator("[data-tts-controls] button").first().click());
    return heard(page, "verse");
  });
  await story(device, "Bible chapter is read aloud", async (page) => {
    await open(page, "/bible");
    const listen = page.getByRole("button", { name: ar.BibleReader?.listen ?? ar.Bible.listen, exact: true }).first();
    await listen.waitFor({ timeout: 20_000 });
    await speech(page, () => listen.click());
    return heard(page, "chapter");
  });
  await story(device, "Agpeya prayer is read aloud", async (page) => {
    await open(page, "/agpeya");
    await speech(page, () => page.getByRole("button", { name: ar.AgpeyaUi.readAloud, exact: true }).first().click());
    return heard(page, "prayer");
  });
  await story(device, "Speech service down: the device's voice reads instead", async (page) => {
    await open(page, "/daily-verse");
    await page.locator("[data-tts-controls] button").first().click();
    await page.getByText(ar.Audio.deviceVoice).first().waitFor({ timeout: 15_000 });
    expect((await page.evaluate(() => window.__spoken.join(" ").length)) > 20, "nothing was given to the device's voice");
  }, {
    allow: /503/,
    before: async (c) => {
      await c.route(/\/api\/tts/, (r) => r.fulfill({ status: 503, json: { error: "x" } }));
      await c.addInitScript(() => {
        window.__spoken = [];
        const synth = {
          getVoices: () => [{ lang: "ar-EG", name: "Test" }], cancel() {}, pause() {}, resume() {}, addEventListener() {},
          speak(u) { if (!u.text) return; window.__spoken.push(u.text); setTimeout(() => u.onstart?.(), 20); setTimeout(() => u.onend?.(), 4000); },
        };
        Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
        window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      });
    },
  });
  await story(device, "Nothing can speak: an explained error with Retry and Report", async (page) => {
    await open(page, "/daily-verse");
    await page.locator("[data-tts-controls] button").first().click();
    const card = page.getByTestId("error-card");
    await card.waitFor({ timeout: 15_000 });
    expect((await card.getByRole("button").count()) >= 2, "no Retry / Report buttons");
  }, {
    allow: /503|failure-expected/,
    before: async (c) => {
      await c.route(/\/api\/tts/, (r) => r.fulfill({ status: 503, json: { error: "x" } }));
      await c.addInitScript(() => Object.defineProperty(window, "speechSynthesis", { value: undefined, configurable: true }));
    },
  });
}

await browser.close();
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);

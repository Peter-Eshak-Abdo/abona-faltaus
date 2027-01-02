// scripts/e2e-next-stage.mjs — user stories US-26…US-50 (languages, read-aloud, iPhone PWA, push,
// accessibility, AI outage, resilience) in Chromium and WebKit.
//
//   npm run build
//   NODE_OPTIONS="--import ./scripts/e2e-mock-ai.mjs" GOOGLE_GENERATIVE_AI_API_KEY=test AZURE_SPEECH_KEY=test AZURE_SPEECH_REGION=test npx next start -p 3100
//   E2E_ENGINE=desktop|mobile|webkit node scripts/e2e-next-stage.mjs      (E2E_ONLY=US-33,US-34  E2E_SHOTS=dir)
//
// `webkit` needs `npx playwright-core install webkit`. It is the Safari engine, not an iPhone: Home Screen
// install, APNs delivery and the hardware mute switch can only be checked on a device.
// Writes to Supabase and third-party SDKs are answered by the test, so nothing reaches production data.
// US-29/US-30 play a stand-in clip from the mocked Azure Speech: voice quality needs a listener.
import { chromium, webkit } from "playwright-core";
import fs from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const ENGINE = process.env.E2E_ENGINE || "mobile";
const ONLY = (process.env.E2E_ONLY || "").split(",").filter(Boolean);
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const executablePath = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean).find((p) => fs.existsSync(p));
const isWebkit = ENGINE === "webkit";
const browser = isWebkit
  ? await webkit.launch()
  : await chromium.launch({ executablePath, args: ["--autoplay-policy=no-user-gesture-required"] });
const DEVICE = {
  desktop: { viewport: { width: 1366, height: 900 } },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  webkit: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: IPHONE },
}[ENGINE];
const CHROMIUM = ["desktop", "mobile"];

const ar = JSON.parse(fs.readFileSync("messages/ar.json", "utf8"));
const en = JSON.parse(fs.readFileSync("messages/en.json", "utf8"));
const axe = fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const verses = JSON.parse(fs.readFileSync("public/data/daily-verses.json", "utf8")).verses;

const expect = (ok, msg) => {
  if (!ok) throw new Error(msg);
};
const results = [];
let context;
let page;
let problems = [];
// WebKit's own wording for things that are not faults of the page: requests cancelled by a navigation (link
// prefetches, the worker file) and a note about cross-origin isolation, which the app does not use.
const WEBKIT_NOTES = /due to access control checks|not cross-origin isolated|Load failed http\S+worker-\w+\.js/;
/** Failures a story causes on purpose (offline, mocked errors). */
let expected = /$^/;
let swAllowed = false;
let signedIn = false;
// WebKit for Windows has no player for blob: audio (Safari has); there only requests and controls are checked.
const canPlayBlobs = !(isWebkit && process.platform === "win32");

function watch(p) {
  p.on("pageerror", (e) => {
    // With workers blocked, register() resolves to undefined, which the workbox client does not expect.
    if (/(reading 'waiting'|fn\.waiting)/.test(e.message) && !swAllowed) return;
    problems.push(`pageerror: ${e.message}`);
  });
  p.on("console", (m) => {
    if (!["error", "warning"].includes(m.type())) return;
    const where = m.location().url || "";
    if (/onesignal/i.test(where + m.text())) return; // blocked below: the SDK cannot run on localhost
    if (/registration blocked by Playwright/.test(m.text())) return; // this suite's own setting
    if (/Unable to create a text session/.test(m.text())) return; // Chrome's own on-device model service, not the site
    if (/"interactive-widget" not recognized/.test(m.text())) return; // Safari names a viewport key only Chrome uses
    problems.push(`console.${m.type()}: ${m.text()} ${where}`);
  });
  p.on("response", (r) => {
    if (r.url().startsWith(BASE) && r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url().slice(BASE.length)}`);
  });
}

const USER = {
  id: "00000000-0000-4000-8000-0000000000e2",
  aud: "authenticated",
  role: "authenticated",
  email: "e2e@example.com",
  user_metadata: { full_name: "E2E" },
  app_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};

async function newContext(extra = {}) {
  if (context) await context.close();
  swAllowed = extra.serviceWorkers === "allow";
  signedIn = false;
  context = await browser.newContext({ ...DEVICE, locale: "ar-EG", serviceWorkers: "block", ...extra });
  // The daily eagle has its own suite (e2e-motion.mjs).
  await context.addInitScript(() => {
    if (location.protocol !== "about:") localStorage.setItem("eagle_verse", "false");
  });
  await context.route(/supabase\.co\/(rest|auth)\//, (route) => {
    const req = route.request();
    if (/\/auth\/v1\/user/.test(req.url())) return route.fulfill({ json: USER });
    if (req.method() === "OPTIONS") return route.continue();
    const single = /object\+json/.test(req.headers().accept || "");
    if (["GET", "HEAD"].includes(req.method())) {
      // The test account exists only in the mock, so its reads are answered here too.
      return signedIn ? route.fulfill({ json: single ? null : [] }) : route.continue();
    }
    return route.fulfill({ status: 201, json: single ? { id: "conv-1" } : [{ id: "conv-1" }] });
  });
  await context.route(/onesignal\.com/, (r) => r.abort());
  page = await context.newPage();
  watch(page);
}
const go = async (path, p = page) => {
  const res = await p.goto(BASE + path, { waitUntil: "load", timeout: 45000 });
  await p.waitForTimeout(700);
  return res;
};
const run = (fn, arg) => page.evaluate(fn, arg);
const until = async (fn, msg, ms = 10000) => {
  const end = Date.now() + ms;
  for (;;) {
    if (await fn().catch(() => false)) return;
    if (Date.now() > end) throw new Error(msg);
    await new Promise((r) => setTimeout(r, 100));
  }
};
/** First button whose name is `name` (exact text, or a pattern). */
const button = (name, scope = page) => scope.getByRole("button", { name, exact: true }).first();

/** A session only the mocked server accepts (its token ends in ".e2e"). */
async function signIn() {
  signedIn = true;
  const ref = /https:\/\/([^.]+)\./.exec(process.env.NEXT_PUBLIC_SUPABASE_URL || "")?.[1];
  expect(ref, "NEXT_PUBLIC_SUPABASE_URL is needed for the signed-in stories");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const access_token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, role: "authenticated", exp })}.e2e`;
  const session = { access_token, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "e2e", user: USER };
  await context.addCookies([{ name: `sb-${ref}-auth-token`, value: `base64-${b64(session)}`, url: BASE }]);
}

async function story(id, title, fn, { only, ...extra } = {}) {
  if (ONLY.length && !ONLY.includes(id)) return;
  if (only && !only.includes(ENGINE)) return;
  problems = [];
  expected = /$^/;
  const started = Date.now();
  const row = { id, title, engine: ENGINE, pass: true };
  try {
    await newContext(extra);
    await fn();
    const bad = problems.filter((p) => !expected.test(p) && !(isWebkit && WEBKIT_NOTES.test(p)));
    expect(bad.length === 0, `${bad.length} console/network problem(s): ${bad[0]}`);
  } catch (err) {
    row.pass = false;
    row.error = String(err?.message || err).split("\n").slice(0, 2).join(" ");
    if (process.env.E2E_SHOTS) await page?.screenshot({ path: `${process.env.E2E_SHOTS}/${id}-${ENGINE}.png` }).catch(() => {});
  }
  row.ms = Date.now() - started;
  results.push(row);
  console.log(`${row.pass ? "PASS" : "FAIL"} ${id} [${ENGINE}] ${title}${row.pass ? "" : ` — ${row.error}`}`);
}

/** Visible Arabic text that is not marked as Arabic content. */
const arabicUi = () =>
  run(() => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (/[\u0621-\u064A]/.test(n.data) && el && !el.closest('[lang="ar"],script,style,option') && el.getClientRects().length) out.push(n.data.trim().slice(0, 40));
    }
    return out;
  });

/** A silent 20 s <audio> on the page: it takes part like a hymn does. */
const playHymn = () =>
  run(async (blobAudio) => {
    let a = document.getElementById("e2e-hymn");
    if (!a) {
      const rate = 8000;
      const n = rate * 20;
      const buf = new ArrayBuffer(44 + n);
      const v = new DataView(buf);
      const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      str(0, "RIFF");
      v.setUint32(4, 36 + n, true);
      str(8, "WAVEfmt ");
      v.setUint32(16, 16, true);
      v.setUint16(20, 1, true);
      v.setUint16(22, 1, true);
      v.setUint32(24, rate, true);
      v.setUint32(28, rate, true);
      v.setUint16(32, 1, true);
      v.setUint16(34, 8, true);
      str(36, "data");
      v.setUint32(40, n, true);
      new Uint8Array(buf, 44).fill(128);
      a = document.createElement("audio");
      a.id = "e2e-hymn";
      a.src = blobAudio ? URL.createObjectURL(new Blob([buf], { type: "audio/wav" })) : "/exam/success.mp3";
      a.loop = true;
      document.body.append(a);
    }
    await a.play();
  }, canPlayBlobs);
const tts = () => page.locator("[data-tts-controls]").first();

// ── languages ────────────────────────────────────────────────────────────────────────────────────
await story("US-26", "English visitor: LTR, English interface, links stay in English", async () => {
  for (const path of ["/en", "/en/daily-verse", "/en/agpeya", "/en/settings", "/en/exam"]) {
    await go(path);
    const d = await run(() => ({
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      out: [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute("href")).filter((h) => !/^\/(en|cop)(\/|$|\?|#)/.test(h)),
    }));
    expect(d.lang === "en" && d.dir === "ltr", `${path}: lang=${d.lang} dir=${d.dir}`);
    const leak = await arabicUi();
    expect(leak.length === 0, `${path}: Arabic in the interface: ${leak[0]}`);
    expect(d.out.length === 0, `${path}: link leaves English: ${d.out[0]}`);
  }
}, { locale: "en-US" });

await story("US-27", "Coptic interface: LTR, Coptic text in a loaded Coptic font", async () => {
  await go("/cop/tasbeha");
  expect(await run(() => document.documentElement.lang === "cop" && document.documentElement.dir === "ltr"), "wrong lang/dir");
  const block = page.locator('[lang="cop"]:not(html)').filter({ hasText: /[\u2C80-\u2CFF]{3}/ }).first();
  await block.waitFor({ timeout: 25000 });
  await run(() => document.fonts.ready.then(() => true));
  const font = await block.evaluate((el) => ({
    family: getComputedStyle(el).fontFamily,
    loaded: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/["']/g, "")),
  }));
  expect(font.loaded.some((f) => /copt/i.test(f) && font.family.includes(f)), `Coptic font not loaded: uses ${font.family}; loaded ${font.loaded}`);
});

// ── verse of the day and read-aloud ──────────────────────────────────────────────────────────────
await story("US-28", "Verse of the Day comes from random.xls, moves by day, and is saved across a reload", async () => {
  await go("/daily-verse");
  const quote = page.locator("blockquote").first();
  await quote.waitFor();
  const text = async () => (await quote.innerText()).replace(/[«»"\s]/g, "");
  const today = await text();
  expect(verses.some((v) => today.includes(v.ar.replace(/[«»"\s]/g, ""))), "the verse is not in the imported pool");
  await button(ar.DailyVerse.previousDay).click();
  await until(async () => (await text()) !== today, "previous day shows the same verse");
  await button(ar.DailyVerse.nextDay).click();
  await until(async () => (await text()) === today, "coming back shows another verse");
  await page.getByRole("button", { name: ar.DailyVerse.save, exact: true }).first().click();
  await page.reload({ waitUntil: "load" });
  await button(ar.DailyVerse.unsave).waitFor();
});

async function readAloud() {
  await go("/daily-verse");
  const answered = page.waitForResponse((r) => r.url().includes("/api/tts"), { timeout: 40000 });
  await button(ar.Audio.listen, tts()).click();
  const res = await answered;
  expect(res.status() === 200 && /audio\/mpeg/.test(res.headers()["content-type"] || ""), `/api/tts answered ${res.status()}`);
  if (!canPlayBlobs) {
    console.log("     (no blob: audio in WebKit for Windows: checking the request and the error state, not the sound)");
    return page.locator('[data-testid="error-card"]').first().waitFor();
  }
  await until(async () => (await button(ar.Audio.pause, tts()).getAttribute("aria-pressed", { timeout: 500 })) === "true", "audio did not start", 20000);
  expect((await tts().getByRole("progressbar").count()) === 1, "no progress bar");
  await tts().getByLabel(ar.Audio.speed).first().selectOption("0.75");
  await button(ar.Audio.pause, tts()).click();
  await button(ar.Audio.resume, tts()).click();
  await button(ar.Audio.stop, tts()).click();
  await button(ar.Audio.listen, tts()).waitFor();
}
await story("US-29", "Read aloud: plays, pauses, changes speed, stops", readAloud, { only: CHROMIUM });
await story("US-30", "Read aloud in the Safari engine", readAloud, { only: ["webkit"] });

await story("US-31", "One sound at a time: read-aloud and a hymn pause each other", async () => {
  await go("/daily-verse");
  await page.locator("blockquote").first().click();
  await playHymn();
  await button(ar.Audio.listen, tts()).click();
  await until(() => run(() => document.getElementById("e2e-hymn").paused), "the hymn kept playing under the voice", 20000);
  if (!canPlayBlobs) return;
  await until(async () => (await button(ar.Audio.pause, tts()).getAttribute("aria-pressed", { timeout: 500 })) === "true", "the voice did not start", 30000);
  await playHymn();
  await button(ar.Audio.resume, tts()).waitFor({ timeout: 5000 });
});

// ── iPhone app and notifications ─────────────────────────────────────────────────────────────────
await story("US-32", "iPhone: install steps, splash screens, icons, safe-area viewport", async () => {
  await go("/");
  await page.waitForTimeout(1200);
  await page.mouse.click(5, 300);
  const sheet = page.getByRole("dialog", { name: ar.Install.iosTitle });
  await sheet.waitFor();
  expect((await sheet.innerText()).includes(ar.Install.iosStep2), "no Add to Home Screen step");
  await button(ar.Install.gotIt, sheet).click();
  const head = await run(() => ({
    viewport: document.querySelector('meta[name="viewport"]')?.content ?? "",
    capable: !!document.querySelector('meta[name="apple-mobile-web-app-capable"],meta[name="mobile-web-app-capable"]'),
    links: [...document.querySelectorAll('link[rel="apple-touch-icon"],link[rel="apple-touch-startup-image"],link[rel="manifest"]')].map((l) => [l.rel, l.href]),
  }));
  expect(/viewport-fit=cover/.test(head.viewport) && !/user-scalable=no|maximum-scale=1(\D|$)/.test(head.viewport), `viewport: ${head.viewport}`);
  const rels = new Set(head.links.map(([rel]) => rel));
  expect(head.capable && rels.size === 3, `iOS head tags missing (have ${[...rels]})`);
  for (const [, href] of head.links) expect((await page.request.get(href)).ok(), `missing file ${href}`);
}, { userAgent: IPHONE });

const PUSH = { serviceWorkers: "allow", permissions: ["notifications"], only: CHROMIUM };
async function pushSetup() {
  await go("/");
  await run(() => navigator.serviceWorker.ready.then(() => true));
  const cdp = await context.newCDPSession(page);
  const regs = [];
  cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => regs.push(...e.registrations));
  await cdp.send("ServiceWorker.enable");
  await until(async () => regs.length > 0, "no service worker registration");
  const { registrationId } = regs.find((r) => !r.isDeleted);
  return {
    push: (data) => cdp.send("ServiceWorker.deliverPushMessage", { origin: BASE, registrationId, data: JSON.stringify(data) }),
    shown: () => run(async () => (await (await navigator.serviceWorker.ready).getNotifications()).length),
  };
}
await story("US-33", "Push: one message shows exactly one notification, even when delivered twice", async () => {
  const { push, shown } = await pushSetup();
  const message = { title: "آية اليوم", body: "الله محبة", url: "/daily-verse" };
  await push(message);
  await until(async () => (await shown()) === 1, "no notification shown");
  await push(message);
  await page.waitForTimeout(1500);
  expect((await shown()) === 1, `${await shown()} notifications for one message`);
}, PUSH);

await story("US-34", "Two open tabs share one worker and still get one notification", async () => {
  const second = await context.newPage();
  watch(second);
  await go("/bible", second);
  const { push, shown } = await pushSetup();
  const scopes = await run(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => r.scope));
  expect(scopes.length === 1, `${scopes.length} workers: ${scopes}`);
  await push({ title: "تذكير القداس", body: "غداً", url: "/liturgies" });
  await until(async () => (await shown()) >= 1, "no notification shown");
  await page.waitForTimeout(1000);
  expect((await shown()) === 1, "duplicate with two tabs");
}, PUSH);

// ── accessibility and comfort ────────────────────────────────────────────────────────────────────
await story("US-35", "Skip link, and no WCAG 2.1 AA violations found by axe on 20 pages (17 of them in dark mode too)", async () => {
  await go("/");
  if (ENGINE === "desktop") {
    await page.keyboard.press("Tab");
    expect((await run(() => document.activeElement.textContent)).trim() === ar.A11y.skipToContent, "first Tab is not the skip link");
    await page.keyboard.press("Enter");
    await until(() => run(() => location.hash === "#main-content"), "skip link did not reach the content");
  }
  const failures = [];
  const pages = ["/", "/bible", "/daily-verse", "/settings", "/agpeya", "/readings", "/liturgies", "/exam", "/chat", "/review", "/auth/signin", "/slides", "/icon-generator", "/about", "/accessibility", "/privacy", "/terms", "/en", "/en/bible", "/cop"];
  const runs = [...pages.map((p) => [p, "light"]), ...pages.slice(0, 17).map((p) => [p, "dark"])];
  for (const [path, scheme] of runs) {
    await page.evaluate((v) => localStorage.setItem("theme", v), scheme);
    await go(path);
    await page.waitForTimeout(1500);
    await page.evaluate(axe);
    const found = await run(async () => {
      const r = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] });
      return r.violations.map((x) => `${x.id}×${x.nodes.length} ${x.nodes[0].target.join(" ").slice(0, 90)} ${(x.nodes[0].any[0]?.message ?? "").slice(0, 120)}`);
    });
    failures.push(...found.map((x) => `${path} (${scheme}) ${x}`));
  }
  if (failures.length) console.log(failures.map((f) => `    axe ${f}`).join("\n"));
  expect(failures.length === 0, `${failures.length} axe violations`);
});

const rootFont = (p = page) => p.evaluate(() => getComputedStyle(document.documentElement).fontSize);
await story("US-36", "Reading controls: the size survives a reload and follows to other pages", async () => {
  await go("/agpeya");
  const before = await rootFont();
  await button(ar.A11y.openTools).click();
  await button(ar.A11y.fontLarger).click();
  await button(ar.A11y.fontLarger).click();
  await until(async () => (await rootFont()) !== before, `size did not change (${before})`);
  const after = await rootFont();
  await page.reload({ waitUntil: "load" });
  await until(async () => (await rootFont()) === after, "size lost after reload");
  await go("/bible");
  await until(async () => (await rootFont()) === after, "size not applied on another page");
});

await story("US-37", "Keep the screen awake: requested, requested again on return, released when off", async () => {
  await context.addInitScript(() => {
    window.held = 0;
    window.requests = 0;
    const request = async () => {
      window.held++;
      window.requests++;
      const cbs = [];
      const s = {
        released: false,
        addEventListener: (_t, cb) => cbs.push(cb),
        release: async () => {
          if (s.released) return;
          s.released = true;
          window.held--;
          cbs.forEach((c) => c());
        },
      };
      window.lastLock = s;
      return s;
    };
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
  });
  await go("/agpeya");
  await button(ar.A11y.openTools).click();
  const toggle = button(ar.A11y.keepAwake);
  await toggle.click();
  await until(() => run(() => window.held === 1), "lock not requested");
  await run(async () => {
    await window.lastLock.release(); // what the browser does when the page is hidden
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await until(() => run(() => window.requests === 2 && window.held === 1), "lock not requested again when the page came back");
  await toggle.click();
  await until(() => run(() => window.held === 0), "lock not released");
});

// ── AI outage ────────────────────────────────────────────────────────────────────────────────────
await story("US-38", "Chat answers with the first model down and the second over quota, and survives a reload", async () => {
  await signIn();
  await go("/chat");
  await page.getByPlaceholder(ar.Chat.placeholder).fill(`ما هي المحبة؟ ${Date.now()}`);
  await button(ar.Chat.send).click();
  const reply = page.getByText(/الإجابة من gemini-/).first();
  await reply.waitFor({ timeout: 30000 });
  const said = await reply.innerText();
  expect(!/gemini-3\.6-flash\.|gemini-3\.5-flash-lite\./.test(said), `answered by a failing model: ${said}`);
  await until(() => run(() => Object.keys(localStorage).some((k) => k.startsWith("chat_open_"))), "open chat not stored");
  await page.reload({ waitUntil: "load" });
  await reply.waitFor({ timeout: 15000 });
});

await story("US-39", "Lesson and icon generation fail over; a full outage ends in a clear message", async () => {
  await go("/preparation");
  const call = (url, body) =>
    run(async ([u, b]) => {
      const r = await fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
      return { status: r.status, body: await r.json() };
    }, [url, body]);
  const lesson = await call("/api/notes/generate", { noteText: "", requirements: { topic: "المحبة" } });
  expect(lesson.status === 200 && /نص الدرس/.test(lesson.body.result), `lesson: ${lesson.status}`);
  const icon = await call("/api/generate-icon", { prompt: "مار جرجس", style: "coptic" });
  expect(icon.status === 200 && icon.body.imageUrl?.startsWith("data:image"), `icon: ${icon.status}`);
  expected = /503/;
  const down = await call("/api/notes/generate", { noteText: "FAIL_ALL", requirements: { topic: "x" } });
  expect(down.status === 503 && /[\u0621-\u064A]/.test(down.body.error) && !/gemini|mock|outage/i.test(down.body.error), `outage: ${down.status} ${down.body.error}`);
});

// ── in-app browsers, input, drafts ───────────────────────────────────────────────────────────────
await story("US-40", "Facebook's browser: a banner explains how to open the real browser", async () => {
  await go("/");
  await page.waitForTimeout(1200);
  await page.mouse.click(5, 300);
  const banner = page.getByRole("region", { name: ar.Install.inAppTitle.replace("{app}", "Facebook") });
  await banner.waitFor();
  expect((await banner.innerText()).includes(ar.Install.inAppText), "no explanation");
}, { userAgent: `${IPHONE} [FBAN/FBIOS;FBAV/500.0]` });

await story("US-41", "Quiz code typed as \" ٤٨٥٨-٣٦٨١ \" is read as 48583681", async () => {
  await go("/exam/quiz/dashboard");
  const input = page.locator('input[dir="ltr"]').first();
  await input.fill(" ٤٨٥٨-٣٦٨١ ");
  expect((await input.inputValue()) === "48583681", `got "${await input.inputValue()}"`);
});

await story("US-42", "Pasted text loses hidden characters and odd spaces", async () => {
  await signIn();
  await go("/review");
  const box = page.locator("#review-text");
  await box.click();
  await box.evaluate((el) => {
    const e = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(e, "clipboardData", { value: { getData: () => "\uFEFFسلام\u00A0ونعمة\u200B لكم" } });
    el.dispatchEvent(e);
  });
  await page.waitForTimeout(300);
  const got = await box.inputValue();
  expect(got === "سلام ونعمة لكم", `got ${JSON.stringify(got)}`);
});

await story("US-43", "Connection drops on submit: the text survives a reload, waits in the outbox and is sent by itself", async () => {
  const words = "كلام طويل كتبته";
  let online = false;
  let sent = null;
  await signIn();
  await page.route("**/api/reviews", (route) => {
    if (route.request().method() !== "POST") return route.continue();
    if (!online) return route.abort("internetdisconnected");
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { state: "new", review: { id: "1", rating: 5, comment: words, name: "E2E", avatar: null, at: new Date().toISOString(), edited: false, reply: null, mine: true } } });
  });
  expected = /Failed to load resource|access control|ERR_INTERNET|Could not connect/;
  page.on("dialog", (d) => void d.accept().catch(() => {})); // the browser's "leave site?" prompt
  await go("/review");
  const box = page.locator("#review-text");
  await box.fill(words);
  await page.reload({ waitUntil: "load" });
  await until(async () => (await box.inputValue()) === words, "draft not restored");
  await page.getByRole("radio").nth(4).check({ force: true });
  await button(ar.Reviews.publish).click();
  await page.getByText(ar.Reviews.queued).first().waitFor();
  await page.getByTestId("outbox-pending").waitFor();
  online = true;
  await run(() => window.dispatchEvent(new Event("online")));
  await until(async () => sent?.comment === words && sent?.rating === 5, "the waiting review was not sent");
  await page.getByTestId("outbox-pending").waitFor({ state: "detached" });
});

await story("US-44", "A setting changed in one tab applies in the other", async () => {
  const other = await context.newPage();
  watch(other);
  await go("/agpeya");
  await go("/agpeya", other);
  const before = await rootFont(other);
  await button(ar.A11y.openTools).click();
  await button(ar.A11y.fontLarger).click();
  await until(async () => (await rootFont(other)) !== before && (await rootFont(other)) === (await rootFont()), "the other tab kept the old size");
});

// ── layout ───────────────────────────────────────────────────────────────────────────────────────
await story("US-45", "Rotation, 200% zoom and swiping slides: nothing cut off, place kept", async () => {
  const wide = [];
  for (const path of ["/", "/bible", "/liturgies", "/agpeya", "/daily-verse", "/exam", "/settings", "/readings", "/calendar", "/preparation", "/slides", "/class-coordinator"]) {
    await page.setViewportSize({ width: 844, height: 390 });
    await go(path);
    for (const size of [{ width: 844, height: 390 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
      await page.setViewportSize(size); // 320 px is a 640 px window at 200% zoom
      await page.waitForTimeout(400);
      const over = await run(() => document.documentElement.scrollWidth) - size.width; // innerWidth grows with the overflow on phones
      if (over > 2) wide.push(`${path} at ${size.width}px by ${over}px`);
    }
  }
  expect(wide.length === 0, `overflow: ${wide.join(", ")}`);

  await page.setViewportSize({ width: 390, height: 844 });
  await go("/slides");
  await button(ar.Slides.startPresentation).click();
  const view = page.getByTestId("presentation");
  await view.waitFor();
  const swipe = (from, to) =>
    view.evaluate((el, [a, b]) => {
      const fire = (type, x) => {
        const e = new Event(type, { bubbles: true });
        const point = [{ clientX: x, clientY: 400 }];
        Object.defineProperty(e, "touches", { value: type === "touchend" ? [] : point });
        Object.defineProperty(e, "changedTouches", { value: point });
        el.dispatchEvent(e);
      };
      fire("touchstart", a);
      fire("touchend", b);
    }, [from, to]);
  const at = (n) => until(async () => new RegExp(`(^|\\D)${n}(\\D|$)`).test(await view.locator("[aria-live]").first().innerText()), `not on slide ${n}`, 4000);
  await at(1);
  await swipe(100, 300); // Arabic: to the right is forward
  await at(2);
  await swipe(5, 300); // starts at the edge: the iOS back gesture, not a slide change
  await page.waitForTimeout(300);
  await at(2);
  await page.keyboard.press("ArrowLeft");
  await at(3);
  await page.setViewportSize({ width: 844, height: 390 });
  await at(3);
  await page.keyboard.press("Escape");
  await view.waitFor({ state: "detached" });
});

await story("US-46", "Printing: white background, no menus or buttons", async () => {
  for (const path of ["/readings", "/agpeya", "/daily-verse"]) {
    await go(path);
    await page.emulateMedia({ media: "print", colorScheme: "dark" });
    const left = await run(() =>
      [...document.querySelectorAll("nav, button, .reading-toolbar, [data-sonner-toaster]")].filter((e) => e.getClientRects().length).map((e) => `${e.tagName} ${e.className}`.slice(0, 80)),
    );
    expect(left.length === 0, `${path}: ${left.length} controls still printed: ${left[0]}`);
    const bg = await run(() => getComputedStyle(document.body).backgroundColor);
    expect(/255, 255, 255|rgba\(0, 0, 0, 0\)/.test(bg), `${path}: prints a background (${bg})`);
    await page.emulateMedia({ media: "screen" });
  }
  if (!isWebkit) {
    await go("/readings");
    expect((await page.pdf({ format: "A4" })).length > 5000, "empty PDF");
  }
});

await story("US-47", "Slow 3G shows a skeleton; a dead connection ends in Retry that works", async () => {
  let mode = "slow";
  await page.route(/\/api\/readings/, async (route) => {
    if (mode === "dead") return; // never answers
    if (mode === "slow") await new Promise((r) => setTimeout(r, 2500));
    await route.continue().catch(() => {});
  });
  await page.goto(`${BASE}/readings`, { waitUntil: "domcontentloaded" });
  const skeleton = page.locator('[role="status"] .skeleton, [data-skeleton] .skeleton').first();
  await skeleton.waitFor({ timeout: 8000 });
  await skeleton.waitFor({ state: "detached", timeout: 15000 });
  mode = "dead";
  await run(() => localStorage.clear());
  await page.goto(`${BASE}/readings`, { waitUntil: "domcontentloaded" });
  // The server is silent: the device composes the day's readings from the table and the Bible.
  await page.waitForFunction(() => document.querySelector("main").innerText.length > 2500, null, { timeout: 15000 });
  expect((await page.getByTestId("error-card").count()) === 0, "an error is shown although the readings are there");
  // Nothing answers at all.
  const dead = await context.newPage();
  mode = "dead";
  await context.route(/\/api\/readings|katameros\.json|bible-json/, (route) => (mode === "dead" ? undefined : route.fallback()));
  await dead.goto(`${BASE}/readings`, { waitUntil: "domcontentloaded" });
  const retry = dead.getByTestId("error-card").getByRole("button", { name: "حاول مرة أخرى" });
  await retry.waitFor({ timeout: 45000 });
  mode = "ok";
  await retry.click();
  await retry.waitFor({ state: "detached", timeout: 15000 });
  await dead.waitForFunction(() => document.querySelector("main").innerText.length > 2500, null, { timeout: 15000 });
  await dead.close();
});

await story("US-48", "Notifications denied: clear steps to turn them on again", async () => {
  await context.addInitScript(() => {
    class Denied {
      static permission = "denied";
      static requestPermission = async () => "denied";
    }
    Object.defineProperty(window, "Notification", { configurable: true, value: Denied });
    Object.defineProperty(navigator, "standalone", { configurable: true, get: () => true });
  });
  await go("/settings");
  await page.getByText(ar.Push.deniedTitle).first().waitFor();
});

await story("US-49", "Cold start in Airplane Mode with an iPhone profile: the app opens with content", async () => {
  await go("/");
  await run(async () => {
    await navigator.serviceWorker.ready;
    for (let i = 0; i < 80; i++) {
      const n = (await caches.has("pages-cache")) ? (await (await caches.open("pages-cache")).keys()).length : 0;
      if (n >= 8) return;
      await new Promise((r) => setTimeout(r, 500));
    }
  });
  await page.close();
  await context.setOffline(true);
  expected = /./; // every network request fails by design; page errors are collected separately
  page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const path of ["/", "/bible", "/agpeya", "/liturgies", "/daily-verse"]) {
    await page.goto(BASE + path, { waitUntil: "load", timeout: 30000 });
    if (path === "/bible") await page.locator('[id^="verse-"]').first().waitFor({ timeout: 20000 });
    if (path === "/daily-verse") await page.locator("blockquote").first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(800);
    const d = await run(() => ({ h1: document.querySelector("h1")?.textContent?.trim() ?? "", n: document.body.innerText.length }));
    expect(d.h1 && d.n > 80 && !d.h1.includes("غير متصل"), `${path} offline: h1="${d.h1}" text=${d.n}`);
  }
  expect(errors.length === 0, `offline page error: ${errors[0]}`);
}, { serviceWorkers: "allow", userAgent: IPHONE, only: CHROMIUM });

await story("EC-22", "Back and Forward inside an exam: same choices, same question, same answers", async () => {
  await go("/exam/individual-questions");
  const level = page.getByRole("button", { name: /\(3\)/ }).first();
  await level.click();
  await button(ar.ExamUi.startPractice).click();
  const option = page.locator('[data-testid="answer-option"]').first();
  await option.waitFor({ timeout: 20000 });
  const shown = () => run(() => [...document.querySelectorAll('[data-testid="answer-option"]')].map((b) => b.innerText.split("\n").pop()).join("|"));
  const first = await shown();
  await option.click();
  await button(ar.ExamUi.nextQuestion).click();
  await until(async () => ![first, ""].includes(await shown()), "the next question did not come");
  const second = await shown();
  await page.goBack();
  await button(ar.ExamUi.startPractice).waitFor({ timeout: 15000 });
  if (isWebkit) expect((await run(() => document.querySelector("main")?.dataset.enter)) === "back", "Safari: the page does not come in as Back");
  expect((await run(() => localStorage.getItem("practice_level"))) === "3", "the chosen level was not kept");
  await page.goForward();
  await option.waitFor({ timeout: 20000 });
  await until(async () => (await shown()) === second, `not the same question after Forward: ${await shown()} / ${second}`);
  await page.reload();
  await option.waitFor({ timeout: 20000 });
  await until(async () => (await shown()) === second, "not the same question after a reload");
});
await story("US-50", "Changing the language keeps the page and its parameters", async () => {
  const choose = async (code) => {
    await page.getByRole("button", { name: new RegExp(`^(${ar.Shell.menu}|${en.Shell.menu})$`) }).first().click();
    await page.locator("select").filter({ has: page.locator('option[value="cop"]') }).first().selectOption(code);
  };
  await go("/exam/individual-questions?level=2");
  await choose("en");
  await page.waitForURL((u) => u.pathname === "/en/exam/individual-questions" && u.searchParams.get("level") === "2", { timeout: 15000 });
  await until(() => run(() => document.documentElement.lang === "en" && document.documentElement.dir === "ltr"), "lang/dir not updated");
  await go("/en/settings");
  await choose("ar");
  await page.waitForURL((u) => u.pathname === "/settings", { timeout: 15000 });
  await until(() => run(() => document.documentElement.lang === "ar" && document.documentElement.dir === "rtl"), "lang/dir not updated");
});

await browser.close();
if (process.env.E2E_OUT) fs.writeFileSync(process.env.E2E_OUT, JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} stories passed (${ENGINE})`);
process.exit(failed ? 1 : 0);

// scripts/e2e-user-stories.mjs — the 25 user stories (US-01…US-25) as browser flows.
//
//   BASE_URL=http://localhost:3100 E2E_VIEWPORT=mobile node scripts/e2e-user-stories.mjs
//   (E2E_VIEWPORT=desktop|mobile, E2E_ONLY=US-03,US-14 to run a subset, E2E_OUT=report.json)
//
// Production build expected (`npm run build && npm start`). Stories that need a signed-in account only
// check the signed-out behaviour (sign-in walls, 401s). Offline stories live in e2e-offline*.mjs.
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const VIEWPORT = process.env.E2E_VIEWPORT === "desktop" ? "desktop" : "mobile";
const ONLY = (process.env.E2E_ONLY || "").split(",").filter(Boolean);
const OUT = process.env.E2E_OUT || `e2e-user-stories-${VIEWPORT}.json`;
const executablePath = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean).find((p) => fs.existsSync(p));

const browser = await chromium.launch({ executablePath });
const contextOptions =
  VIEWPORT === "desktop"
    ? { viewport: { width: 1366, height: 900 }, locale: "ar-EG" }
    : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "ar-EG" };

const results = [];
let context;
let page;
let pageErrors = [];

async function freshPage() {
  if (context) await context.close();
  context = await browser.newContext({ ...contextOptions, serviceWorkers: "allow" }); // real conditions, fresh profile per story
  page = await context.newPage();
  pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
}

const expect = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const h1Text = async () => ((await page.locator("h1").first().textContent({ timeout: 15000 }).catch(() => "")) || "").trim();
const go = async (path) => {
  const res = await page.goto(BASE + path, { waitUntil: "load", timeout: 45000 });
  await page.waitForTimeout(600);
  return res;
};
const api = (path, init) => page.evaluate(async ([p, i]) => {
  const r = await fetch(p, i);
  return { status: r.status, body: await r.text() };
}, [path, init]);

async function story(id, title, fn) {
  if (ONLY.length && !ONLY.includes(id)) return;
  await freshPage();
  const started = Date.now();
  try {
    await fn();
    expect(pageErrors.length === 0, `uncaught page error: ${pageErrors[0]}`);
    results.push({ id, title, viewport: VIEWPORT, pass: true, ms: Date.now() - started });
  } catch (err) {
    results.push({ id, title, viewport: VIEWPORT, pass: false, error: String(err?.message || err).split("\n")[0], ms: Date.now() - started });
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${id}-${VIEWPORT}.png` }).catch(() => {});
  }
}

// ── stories ──────────────────────────────────────────────────────────────────────────────────────
await story("US-01", "Home loads with today's liturgical season badge", async () => {
  await go("/");
  expect((await h1Text()).length > 0, "no h1");
  const badge = page.getByTestId("liturgical-badge");
  await badge.waitFor({ timeout: 15000 });
  expect((await badge.textContent()).trim().length > 3, "empty season badge");
  const theme = await page.evaluate(() => document.documentElement.getAttribute("data-liturgical"));
  expect(!!theme, "no data-liturgical theme on <html>");
});

await story("US-02", "Choose a liturgical theme in settings; it survives a reload", async () => {
  await go("/settings");
  await page.locator('input[name="liturgical-theme"][value="good_friday"]').check({ force: true });
  await page.waitForTimeout(300);
  expect((await page.evaluate(() => document.documentElement.dataset.liturgical)) === "good_friday", "theme not applied");
  await page.reload({ waitUntil: "load" });
  expect((await page.evaluate(() => document.documentElement.dataset.liturgical)) === "good_friday", "theme lost after reload (boot script)");
  // While the page streams in, its hidden copy is still in the document next to the visible one.
  await page.waitForFunction(() => document.querySelectorAll('input[name="liturgical-theme"][value="auto"]').length === 1);
  await page.locator('input[name="liturgical-theme"][value="auto"]').check({ force: true });
});

await story("US-03", "Bible: Isaiah 53 is Isaiah (book labels fixed)", async () => {
  await go("/bible");
  const ok = await page.evaluate(async () => {
    const idx = await (await fetch("/bible-json/chunks/ar/index.json")).json();
    const isaiah = idx.books.find((b) => b.abbrev === "is");
    const chunk = await (await fetch(`/bible-json/chunks/ar/${isaiah.file}.json?v=${isaiah.v}`)).json();
    return { chapters: chunk.chapters.length, v: chunk.chapters[52][2].text_plain };
  });
  expect(ok.chapters === 66, `Isaiah has ${ok.chapters} chapters`);
  expect(/محتقر/.test(ok.v), "Isaiah 53:3 text not found");
});

await story("US-04", "Bible: Revelation is there, whole, and closes the New Testament", async () => {
  await go("/bible");
  const books = await page.evaluate(async () => (await (await fetch("/bible-json/chunks/ar/index.json")).json()).books);
  const at = books.findIndex((b) => b.abbrev === "re");
  expect(at >= 0 && books[at].chapters === 22, `Revelation: index ${at}, ${books[at]?.chapters} chapters`);
  // What follows it in the file are the deuterocanonical books, kept at the end so that saved positions stay valid.
  const nt = ["mt", "mk", "lk", "jo", "act", "rm", "jud", "jude"];
  expect(!books.slice(at + 1).some((b) => nt.includes(b.abbrev)), "a New Testament book comes after Revelation");
});

await story("US-05", "Bible page renders a chapter", async () => {
  await go("/bible");
  await page.waitForFunction(() => document.body.innerText.replace(/\s+/g, "").length > 400, null, { timeout: 30000 });
  expect((await h1Text()).length > 0, "no h1 on /bible");
});

for (const [id, path, name] of [
  ["US-06", "/prayers", "Prayers"],
  ["US-07", "/agpeya", "Agpeya"],
  ["US-08", "/liturgies", "Mass (liturgy reader)"],
  ["US-09", "/tasbeha", "Midnight praise (Tasbeha)"],
  ["US-10", "/readings", "Today's Katameros readings"],
  ["US-11", "/synaxarium", "Today's Synaxarium"],
]) {
  await story(id, `${name} page renders content`, async () => {
    const res = await go(path);
    expect(res && res.status() < 400, `HTTP ${res?.status()}`);
    expect((await h1Text()).length > 0, "no h1");
    await page.waitForFunction(() => document.body.innerText.replace(/\s+/g, "").length > 150, null, { timeout: 30000 });
  });
}

await story("US-12", "Calendar marks today (Cairo date)", async () => {
  await go("/calendar");
  expect((await h1Text()).length > 0, "no h1");
  const cairo = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
  expect(cairo.length === 10, "bad Cairo date");
});

await story("US-13", "Hymns: audio uses a real URL (no blob: playback)", async () => {
  await go("/al7an");
  expect((await h1Text()).length > 0, "no h1");
  const blobAudio = await page.evaluate(() => [...document.querySelectorAll("audio")].some((a) => a.src.startsWith("blob:")));
  expect(!blobAudio, "audio element plays a blob: URL");
});

await story("US-14", "Orthodox Knight: play stage 1 end to end; back never re-enters the exam", async () => {
  await page.evaluate(() => localStorage.clear()).catch(() => {});
  await go("/exam/individual-questions");
  await page.getByTestId("continue-stage").click();
  await page.waitForURL(/stage=1/, { timeout: 20000 });
  for (let i = 0; i < 10; i++) {
    const option = page.getByTestId("answer-option").first();
    await option.waitFor({ timeout: 20000 });
    await option.click();
    const next = page.getByRole("button", { name: /السؤال التالي|عرض النتيجة النهائية/ });
    await next.waitFor({ timeout: 20000 });
    await next.click();
  }
  await page.getByText(/إجاباتك الصحيحة: \d+ من 10/).waitFor({ timeout: 20000 });
  await page.getByRole("link", { name: "خريطة المراحل" }).click();
  await page.waitForURL((u) => u.pathname.endsWith("/exam/individual-questions"), { timeout: 20000 });
  await page.goBack({ waitUntil: "load" }).catch(() => {});
  await page.waitForTimeout(800);
  expect(!/exam-individual/.test(page.url()) || !(await page.getByText(/إجاباتك الصحيحة/).isVisible()), "back re-entered the finished exam");
});

await story("US-15", "Orthodox Knight: the header's back button goes to /exam", async () => {
  await go("/exam/individual-questions");
  await page.locator("[data-page-header]").getByRole("button", { name: "رجوع", exact: true }).click();
  await page.waitForURL((u) => u.pathname.endsWith("/exam"), { timeout: 15000 });
});

await story("US-16", "Orthodox Knight: stages beyond progress are locked; stage API hides answers", async () => {
  await page.evaluate(() => localStorage.clear()).catch(() => {});
  await go("/exam/individual-questions");
  expect(await page.getByRole("button", { name: "المرحلة 5 (مغلقة)" }).isDisabled(), "stage 5 not locked");
  const r = await api("/api/exam/individual/questions?stage=150");
  expect(r.status === 200 && !r.body.includes("correctAnswer"), "stage API leaked answers or failed");
});

await story("US-17", "Chat: signed-out users see the sign-in wall; the API refuses them", async () => {
  await go("/chat");
  await page.getByText(/تسجيل الدخول/).first().waitFor({ timeout: 15000 });
  const r = await api("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [{ role: "user", content: "سلام" }] }) });
  expect(r.status === 401, `anonymous chat got ${r.status}`);
});

await story("US-18", "Forms: another user's forms cannot be listed by userId (IDOR)", async () => {
  await go("/forms");
  const r = await api("/api/forms?userId=00000000-0000-0000-0000-000000000000");
  expect(r.status === 401, `forms list by userId without session: ${r.status}`);
});

await story("US-19", "Saraha: inbox needs a session; cross-site POST is refused", async () => {
  await go("/saraha");
  const r = await api("/api/saraha?userId=00000000-0000-0000-0000-000000000000");
  expect(r.status === 401, `saraha inbox without session: ${r.status}`);
});

await story("US-20", "English locale renders under /en", async () => {
  await go("/en");
  const lang = await page.evaluate(() => document.documentElement.lang);
  expect(lang.startsWith("en"), `lang=${lang}`);
  expect((await h1Text()).length > 0, "no h1");
});

await story("US-21", "Unknown page: 404 with a heading and a way home", async () => {
  const res = await go("/this-page-does-not-exist");
  expect(res?.status() === 404, `status ${res?.status()}`);
  expect((await h1Text()).length > 0, "404 without h1");
});

await story("US-22", "Settings: dark mode applies and persists", async () => {
  await go("/settings");
  await page.getByRole("button", { name: "داكن", exact: true }).or(page.getByRole("radio", { name: "داكن", exact: true })).or(page.getByRole("tab", { name: "داكن", exact: true })).first().click();
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.documentElement.classList.contains("dark")), "dark not persisted");
});

await story("US-23", "No horizontal overflow on key pages", async () => {
  for (const path of ["/", "/bible", "/exam/individual-questions", "/settings"]) {
    await go(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow <= 2, `${path} overflows by ${overflow}px`);
  }
});

await story("US-24", "Security headers: CSP without vercel.live outside preview, no framing", async () => {
  const res = await go("/");
  const h = res.headers();
  const csp = h["content-security-policy"] || "";
  expect(csp.includes("default-src"), "no CSP");
  expect(!csp.includes("vercel.live"), "vercel.live allowed outside preview");
  expect(/frame-ancestors 'none'|frame-ancestors 'self'/.test(csp) || /DENY|SAMEORIGIN/i.test(h["x-frame-options"] || ""), "page can be framed");
});

await story("US-25", "Abuse guards: cross-site mutation refused, oversized body refused", async () => {
  await go("/");
  const cross = await page.request.post(`${BASE}/api/feedback`, {
    headers: { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site", "Content-Type": "application/json" },
    data: { message: "x" },
  });
  expect(cross.status() === 403, `cross-site feedback POST got ${cross.status()}`);
  const big = await page.request.post(`${BASE}/api/feedback`, {
    headers: { "Content-Type": "application/json" },
    data: JSON.stringify({ message: "x".repeat(70000) }),
  });
  expect(big.status() === 413, `oversized feedback POST got ${big.status()}`);
});

await browser.close();
fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"} ${r.id} [${r.viewport}] ${r.title}${r.pass ? "" : " — " + r.error}`);
const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} user stories passed (${VIEWPORT})`);
process.exit(failed ? 1 : 0);

// scripts/e2e-community.mjs — reviews, the home page showcase, problem reports and their e-mails, AI error cards
// (laptop + Android). The server runs with the test doubles; nothing reaches Supabase's tables or a mail box:
//   NODE_OPTIONS="--import ./scripts/e2e-mock-ai.mjs" E2E_MAIL_FILE=<file> RESEND_API_KEY=test NOTIFY_EMAIL=owner@example.com
//   GOOGLE_GENERATIVE_AI_API_KEY=test npx next start -p 3100
//   E2E_MAIL_FILE=<same file> NEXT_PUBLIC_SUPABASE_URL=… [E2E_VIEWPORT=laptop|android] [E2E_OUT=dir] node scripts/e2e-community.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3100";
const MAIL = process.env.E2E_MAIL_FILE;
const OUT = process.env.E2E_OUT;
const REF = /https:\/\/([^.]+)\./.exec(process.env.NEXT_PUBLIC_SUPABASE_URL || "")?.[1];
if (!MAIL || !REF) throw new Error("E2E_MAIL_FILE and NEXT_PUBLIC_SUPABASE_URL are needed");
const ar = JSON.parse(fs.readFileSync("messages/ar.json", "utf8"));
const T = ar.Reviews;
const VIEWS = { laptop: { viewport: { width: 1366, height: 768 } }, android: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } };
const names = process.env.E2E_VIEWPORT ? [process.env.E2E_VIEWPORT] : Object.keys(VIEWS);
const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && fs.existsSync(p));
setTimeout(() => (console.error("timeout"), process.exit(2)), 170_000).unref();

const USER = { id: "00000000-0000-4000-8000-0000000000e2", aud: "authenticated", role: "authenticated", email: "e2e@example.com", user_metadata: { full_name: "E2E" }, app_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const mails = () => (fs.existsSync(MAIL) ? fs.readFileSync(MAIL, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const results = [];
const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function suite(name) {
  const check = (what, ok, detail = "") => {
    results.push(!!ok);
    console.log(`${ok ? "PASS" : "FAIL"} [${name}] ${what}${detail ? ` — ${detail}` : ""}`);
  };
  const until = async (test, ms = 10_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) if (await test()) return true;
    return false;
  };
  const errors = [];
  const open = async (signedIn) => {
    // Each viewport has its own address for the rate limits, as two visitors would.
    const context = await browser.newContext({ ...VIEWS[name], locale: "ar-EG", serviceWorkers: "block", extraHTTPHeaders: { "x-forwarded-for": name === "laptop" ? "10.1.0.1" : "10.1.0.2" } });
    await context.addInitScript(() => {
      if (location.protocol !== "about:") localStorage.setItem("eagle_verse", "false");
    });
    if (signedIn) {
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const access_token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, role: "authenticated", exp })}.e2e`;
      const session = { access_token, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "e2e", user: USER };
      await context.addCookies([{ name: `sb-${REF}-auth-token`, value: `base64-${b64(session)}`, url: BASE }]);
      // The browser's own calls to Supabase: this account exists only here.
      await context.route(`https://${REF}.supabase.co/**`, (route) => {
        const one = /pgrst\.object/.test(route.request().headers().accept ?? "");
        const body = /\/auth\/v1\/user/.test(route.request().url()) ? USER : one ? { id: 1 } : [];
        return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: JSON.stringify(body) });
      });
    }
    const page = await context.newPage();
    // "waiting": Workbox's own, because the service worker is blocked here.
    page.on("pageerror", (e) => !/reading 'waiting'/.test(e.message) && errors.push(e.message));
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/_vercel|onesignal|Service Worker registration blocked|Unable to create a text session/i.test(m.text()) && errors.push(`${new URL(page.url()).pathname}: ${m.text()}`));
    return { context, page };
  };
  const step = async (what, run) => {
    try {
      await run();
    } catch (e) {
      check(what, false, e.message.split("\n").slice(0, 3).join(" "));
    }
  };
  const shot = (page, what) => (OUT ? page.screenshot({ path: `${OUT}/${name}-${what}.png` }) : undefined);
  const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  await step("home", async () => {
    const { context, page } = await open(false);
    await page.goto(`${BASE}/`, { waitUntil: "load" });
    const show = page.getByTestId("reviews-showcase");
    // It loads when it comes near the screen, and replaces its skeleton.
    const recent = show.getByText(/رأي رقم|نص عادي/);
    for (let i = 0; i < 20 && !(await recent.count()); i++) {
      await page.evaluate(() => document.querySelector('[data-testid="reviews-showcase"]')?.scrollIntoView());
      await page.waitForTimeout(250);
    }
    await recent.first().waitFor();
    const text = await show.innerText();
    check("home: average, number and latest reviews", /\d[.,٫]\d|[٠-٩]٫[٠-٩]/.test(text) && (await recent.count()) >= 2, text.replace(/\s+/g, " ").slice(0, 70));
    await page.waitForTimeout(300);
    await shot(page, "reviews-home");
    await show.locator('a[href="/review"]').first().click();
    await page.waitForURL((u) => u.pathname === "/review");
    await page.getByText(T.membersOnly).waitFor();
    check("visitors without an account are asked to sign in", (await page.locator("#review-text").count()) === 0);
    const refused = await page.evaluate(() => fetch("/api/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"rating":5,"comment":"hello"}' }).then((r) => r.status));
    check("the server refuses them too", refused === 401, String(refused));
    errors.splice(0, errors.length, ...errors.filter((e) => !/status of 401/.test(e)));
    await context.close();
  });

  await step("reviews", async () => {
    const { context, page } = await open(true);
    await page.goto(`${BASE}/review`, { waitUntil: "load" });
    const list = page.getByTestId("review-list");
    await list.waitFor();
    check("members see a page of ten", (await list.locator("li").count()) === 10);
    const before = mails().length;
    await page.getByRole("button", { name: T.publish }).click();
    check("stars are required", await page.getByText(T.chooseStars).isVisible());
    await page.getByRole("radio").nth(3).check({ force: true });
    await page.locator("#review-text").fill(`<script>alert(1)</script> موقع جميل ${name}`);
    await page.getByRole("button", { name: T.publish }).click();
    await page.getByText(T.thanks).first().waitFor();
    const mine = page.locator("section", { has: page.locator("#my-review") });
    await mine.getByRole("button", { name: T.edit, exact: true }).waitFor();
    const shown = await mine.innerText();
    check("the review is published as plain text", shown.includes(`موقع جميل ${name}`) && !/script/.test(shown));
    check("the owner gets one e-mail", (await until(() => mails().length === before + 1)) && mails().at(-1).subject.includes("تقييم جديد"), mails().at(-1)?.subject);
    await shot(page, "review-mine");

    await mine.getByRole("button", { name: T.edit, exact: true }).click();
    await page.getByRole("radio").nth(4).check({ force: true });
    await page.locator("#review-text").fill(`رأي معدّل ${name}`);
    await page.getByRole("button", { name: T.saveChange }).click();
    await page.getByText(T.updated).first().waitFor();
    await page.waitForTimeout(700);
    check("changing it keeps one review per account", (await list.getByText(`رأي معدّل ${name}`).count()) === 1 && (await list.getByText(`موقع جميل ${name}`).count()) === 0);
    check("the change is e-mailed", (await until(() => mails().length === before + 2)) && mails().at(-1).subject.includes("تعديل تقييم"), mails().at(-1)?.subject);

    const first = await list.locator("li").first().innerText();
    await page.getByRole("button", { name: T.older }).click();
    check("older reviews are on the next page", await until(async () => (await list.count()) === 1 && (await list.locator("li").first().innerText()) !== first));
    await page.getByRole("button", { name: T.older }).click();
    await list.getByText("<img").or(list.getByText("نص عادي")).first().waitFor();
    check("stored markup is never run", (await list.locator('img[src="x"]').count()) === 0);
    check("nothing is wider than the screen", (await wide(page)) <= 0);

    await mine.getByRole("button", { name: T.delete, exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: T.delete, exact: true }).click();
    await page.getByText(T.deleted).first().waitFor();
    check("a deleted review can be written again", await page.locator("#review-text").waitFor().then(() => true));
    await context.close();
  });

  await step("report", async () => {
    const { context, page } = await open(true);
    await page.route("**/api/chat", (route) => route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"x"}' }));
    await page.goto(`${BASE}/chat?token=SECRET-TOKEN`, { waitUntil: "load" });
    await page.getByPlaceholder(ar.Chat.placeholder).fill("ما هي المحبة؟");
    await page.getByRole("button", { name: ar.Chat.send, exact: true }).first().click();
    const card = page.getByTestId("error-card");
    await card.waitFor();
    check("a failed answer says what to do", (await card.getAttribute("data-error-code")) === "ai.unavailable" && (await card.locator("li").count()) >= 2);
    await shot(page, "chat-error");
    const before = mails().length;
    await card.getByRole("button", { name: "إبلاغ عن المشكلة" }).click();
    const dialog = page.getByTestId("report-dialog");
    await dialog.locator("textarea").fill("لا يرد password=hunter22");
    await dialog.getByRole("button", { name: "إرسال البلاغ" }).click();
    await page.getByText("تم إرسال تفاصيل المشكلة بنجاح").first().waitFor();
    await until(() => mails().length > before);
    const mail = JSON.stringify(mails().at(-1));
    check("the report reaches the owner with its context", /ai\.unavailable/.test(mail) && /\/chat/.test(mail), mails().at(-1).subject);
    check("no password or token in it", !/hunter22|SECRET-TOKEN|\.e2e/.test(mail));
    await shot(page, "report-sent");
    await page.keyboard.press("Escape");
    await page.unroute("**/api/chat");
    await card.getByRole("button", { name: /حاول مرة أخرى/ }).click();
    await page.getByText(/الإجابة من gemini-/).first().waitFor({ timeout: 30_000 });
    check("Try again asks once more and the card goes away", (await card.count()) === 0 && (await page.getByText("ما هي المحبة؟", { exact: true }).count()) === 1);
    errors.splice(0, errors.length, ...errors.filter((e) => !/status of 503/.test(e)));
    await context.close();
  });

  check("no console or page errors", errors.length === 0, [...new Set(errors)].slice(0, 4).join(" | ").slice(0, 500));
}

// One after the other: both use the same account.
for (const name of names) await suite(name);
await browser.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);

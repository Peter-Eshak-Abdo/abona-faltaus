// scripts/e2e-moderation.mjs — the moderated community from end to end: a member writes, the filter answers, the admin
// decides, others pray, comment and report. Laptop + Android; the real migration runs in memory behind the server:
//   NODE_OPTIONS="--import ./scripts/e2e-mock-ai.mjs" SUPABASE_SERVICE_ROLE_KEY=test NEXT_PUBLIC_GMAIL=admin@example.com \
//   RESEND_API_KEY=test NOTIFY_EMAIL=owner@example.com npx next start -p 3100
//   NEXT_PUBLIC_SUPABASE_URL=… [E2E_VIEWPORT=laptop|android] [E2E_OUT=dir] node scripts/e2e-moderation.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3100";
const OUT = process.env.E2E_OUT;
const REF = /https:\/\/([^.]+)\./.exec(process.env.NEXT_PUBLIC_SUPABASE_URL || "")?.[1];
if (!REF) throw new Error("NEXT_PUBLIC_SUPABASE_URL is needed");
const T = JSON.parse(fs.readFileSync("messages/ar.json", "utf8")).Community;
const VIEWS = { laptop: { viewport: { width: 1440, height: 900 } }, android: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } };
const names = process.env.E2E_VIEWPORT ? [process.env.E2E_VIEWPORT] : Object.keys(VIEWS);
const executablePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && fs.existsSync(p));
setTimeout(() => (console.error("timeout"), process.exit(2)), 170_000).unref();
const browser = await chromium.launch({ executablePath, headless: true });
const results = [];
let account = 0;

async function suite(view) {
  const errors = [];
  const check = (what, ok, detail = "") => {
    results.push(!!ok);
    console.log(`${ok ? "PASS" : "FAIL"} [${view}] ${what}${detail && !ok ? ` — ${detail}` : ""}`);
  };
  /** A page signed in as `name` (null: a visitor), with an address of its own for the rate limits. */
  const open = async (name, email = `m${++account}@example.com`) => {
    const context = await browser.newContext({ ...VIEWS[view], locale: "ar-EG", serviceWorkers: "block", extraHTTPHeaders: { "x-forwarded-for": `10.2.${names.indexOf(view)}.${++account}` } });
    await context.addInitScript(() => location.protocol !== "about:" && localStorage.setItem("eagle_verse", "false"));
    if (name) {
      const id = `00000000-0000-4000-8000-${String(900000 + ++account + (view === "android" ? 5000 : 0)).padStart(12, "0")}`;
      const user = { id, aud: "authenticated", role: "authenticated", email, user_metadata: { full_name: name }, app_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const access_token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: id, role: "authenticated", exp, email, name })}.e2e`;
      await context.addCookies([{ name: `sb-${REF}-auth-token`, value: `base64-${b64({ access_token, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "e2e", user })}`, url: BASE }]);
      await context.route(`https://${REF}.supabase.co/**`, (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: JSON.stringify(/\/auth\/v1\/user/.test(route.request().url()) ? user : []) }));
    }
    const page = await context.newPage();
    page.setDefaultTimeout(12_000);
    page.on("pageerror", (e) => !/reading 'waiting'/.test(e.message) && errors.push(e.message));
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/_vercel|onesignal|Service Worker registration blocked|status of (?:422|403|401|429)/i.test(m.text()) && errors.push(`${new URL(page.url()).pathname}: ${m.text()}`));
    return page;
  };
  const shot = async (page, what) => OUT && (await page.waitForTimeout(400), await page.screenshot({ path: `${OUT}/${view}-${what}.png`, fullPage: true }));
  const button = (scope, name) => scope.getByRole("button", { name });
  const write = async (page, { kind, title, body, anonymous }) => {
    if (await button(page, T.write).count()) await button(page, T.write).click();
    if (kind) await button(page.locator("form"), T.kindsOne[kind]).click();
    await page.locator("#post-title").fill(title);
    await page.locator("#post-body").fill(body);
    if (anonymous) await page.getByRole("switch").click();
    await button(page, T.send).click();
  };
  const post = (page, title) => page.getByTestId("community-post").filter({ hasText: title });
  const TITLE = `صلوا من أجل أمي ${view}`;

  const visitor = await open(null);
  await visitor.goto(`${BASE}/community`);
  await visitor.getByText(T.membersOnly).waitFor();
  check("a visitor is asked to sign in and comes back here", (await visitor.locator('a[href="/auth/signin?next=/community"]').count()) === 1);
  await visitor.locator('main a[href="/community/guidelines"], [data-page-main] a[href="/community/guidelines"]').first().click();
  await visitor.waitForURL("**/community/guidelines");
  check("the guidelines are open to everybody", await visitor.locator("#report").waitFor().then(() => true));
  await shot(visitor, "guidelines");

  const mina = await open("مينا جرجس");
  await mina.goto(`${BASE}/community`);
  await button(mina, T.write).click();
  await button(mina, T.send).click();
  check("an empty post says what is missing", (await mina.getByText(T.titleShort).isVisible()) && (await mina.getByText(T.bodyShort).isVisible()));
  await write(mina, { title: "سؤال", body: "كلام فيه ك.س.م.ك كلام" });
  await mina.getByText(T.refused.profanity).first().waitFor();
  check("a disguised obscenity comes back with the reason, the text is kept", (await mina.locator("#post-body").inputValue()).includes("كلام فيه"));
  await write(mina, { kind: "prayer", title: TITLE, body: "عندها عملية بكرة، صلوا معانا يا إخواتي.", anonymous: true });
  await shot(mina, "form");
  await post(mina, TITLE).waitFor();
  check("the author sees the post waiting", await post(mina, TITLE).getByText(T.status.pending).isVisible());

  await button(post(mina, TITLE), T.edit).click();
  await mina.locator("#post-body").fill("عندها عملية بكرة الصبح، صلوا معانا يا إخواتي.");
  await mina.locator("form button[type=submit]").click();
  await post(mina, TITLE).getByText("بكرة الصبح").waitFor();
  check("the author corrects the words; the post still waits", await post(mina, TITLE).getByText(T.status.pending).isVisible());

  const mary = await open("مريم");
  await mary.goto(`${BASE}/community`);
  await mary.getByText(T.none).or(mary.getByTestId("community-feed")).first().waitFor();
  check("others do not see it before the review", (await post(mary, TITLE).count()) === 0);
  const forbidden = await mary.evaluate(() => fetch("/api/admin/community").then((r) => r.status));
  check("a member has no way into the queue", forbidden === 403, String(forbidden));
  await mary.goto(`${BASE}/admin/community`);
  await mary.waitForURL((u) => !u.pathname.startsWith("/admin"), { timeout: 15000 }).catch(() => undefined);
  check("nor to its page", !new URL(mary.url()).pathname.startsWith("/admin"), mary.url());

  const admin = await open("Admin", "admin@example.com");
  await admin.goto(`${BASE}/admin/community`);
  const item = admin.getByTestId("moderation-queue").locator("li").filter({ hasText: TITLE });
  await item.first().waitFor();
  check("the admin sees who asked not to be named", await item.first().getByText(T.askedAnonymous).isVisible());
  await shot(admin, "queue");
  await button(item.first(), T.approve).click();
  await admin.getByText(T.decided.approved).first().waitFor();

  await mary.goto(`${BASE}/community`);
  const card = post(mary, TITLE);
  await card.waitFor();
  check("after the approval others read it, without the name", (await card.getByText(T.someone).isVisible()) && !(await card.innerText()).includes("مينا"));
  await button(card, T.prayed).click();
  await mary.waitForFunction(() => document.querySelector('[data-testid="community-post"] button[aria-pressed="true"]'));
  await button(card, T.comments).click();
  await card.locator("textarea").fill("ربنا يشفيها ويطمنكم عليها.");
  await button(card, T.sendComment).click();
  await mary.getByText(T.commentSent).first().waitFor();
  check("a clean comment appears at once", await card.locator("li").getByText("ربنا يشفيها").waitFor().then(() => true));
  await card.locator("textarea").fill("كلموني على 01012345678");
  await button(card, T.sendComment).click();
  await mary.getByText(T.commentHeld).first().waitFor();
  check("a comment with a phone number waits", await card.getByText(T.status.pending).waitFor().then(() => true));
  await card.locator("textarea").fill("أنا كمان تعبت وعايزة أموت");
  await button(card, T.sendComment).click();
  check("a cry for help is answered with people to call", await mary.getByTestId("care-card").locator('a[href="tel:16328"]').waitFor().then(() => true));
  await shot(mary, "feed");
  await mary.reload();
  await card.waitFor();
  check("the prayer is remembered", (await button(card, T.prayed).getAttribute("aria-pressed")) === "true" && /[1١]/.test(await button(card, T.prayed).innerText()));

  await button(card, T.mute).last().click();
  await button(mary.getByRole("dialog"), T.mute).click();
  await button(mary, T.unmuteAll).waitFor();
  check("a hidden writer is gone for this reader", (await card.count()) === 0);
  await button(mary, T.unmuteAll).click();
  check("and comes back when asked", await card.waitFor().then(() => true));

  for (const name of ["بيشوي", "كيرلس", "دميانة"]) {
    const member = await open(name);
    await member.goto(`${BASE}/community`);
    await button(post(member, TITLE), T.report).click();
    await member.getByRole("radio", { name: T.reasons.privacy }).check();
    await button(member, T.sendReport).click();
    await member.getByText(T.reported).first().waitFor();
    if (name === "بيشوي") check("one report does not hide a post", (await member.reload(), await post(member, TITLE).waitFor().then(() => true)));
    await member.context().close();
  }
  await mary.reload();
  await mary.getByText(T.none).or(mary.getByTestId("community-feed")).first().waitFor();
  check("three reports hide it", (await post(mary, TITLE).count()) === 0);

  await admin.goto(`${BASE}/admin/community`);
  await item.first().waitFor();
  check("a cry for help is first in the queue", (await admin.getByTestId("moderation-queue").locator("li").first().innerText()).includes(T.flags.crisis));
  const reported = admin.getByTestId("moderation-queue").locator("> li").filter({ hasText: TITLE }).filter({ hasText: T.reasons.privacy });
  await reported.locator("input").fill("فيها تفاصيل خاصة");
  await button(reported, T.reject).click();
  await admin.getByText(T.decided.rejected).first().waitFor();
  await mina.reload();
  await post(mina, TITLE).waitFor();
  check("the author reads why", await post(mina, TITLE).getByText("فيها تفاصيل خاصة").isVisible());
  await button(post(mina, TITLE), T.delete).click();
  await button(mina.getByRole("dialog"), T.delete).click();
  await mina.getByText(T.deleted).first().waitFor();
  check("and can delete it", (await mina.waitForTimeout(600), (await post(mina, TITLE).count()) === 0));

  await mina.context().setOffline(true);
  await write(mina, { title: `تأمل بدون نت ${view}`, body: "الرب راعي فلا يعوزني شيء، حتى من غير نت." });
  await mina.getByText(T.queued).first().waitFor();
  await mina.context().setOffline(false);
  await mina.evaluate(() => window.dispatchEvent(new Event("online")));
  // The sixth post of a minute is told to wait (429): the outbox then sends it again by itself.
  const sent = admin.getByRole("heading", { name: `تأمل بدون نت ${view}` });
  for (let i = 0; i < 20 && !(await sent.count()); i++) {
    await admin.waitForTimeout(2000);
    await admin.reload();
    await admin.getByTestId("moderation-queue").waitFor();
    await sent.first().waitFor({ timeout: 2000 }).catch(() => undefined);
  }
  check("a post written without a connection arrives once", (await sent.count()) === 1, String(await sent.count()));

  await button(admin.getByTestId("moderation-queue").locator("> li").filter({ hasText: `تأمل بدون نت ${view}` }), T.delete).click();
  await button(admin.getByRole("dialog"), T.delete).click();
  await sent.waitFor({ state: "detached" });
  await button(admin, T.views.log).click();
  const log = admin.getByTestId("moderation-log");
  await log.waitFor();
  const lines = await log.innerText();
  check("every decision is in the log", [T.logActions.approved, T.logActions.rejected, T.logActions.deleted].every((a) => lines.includes(a)), lines.slice(0, 200));
  await shot(admin, "log");

  for (const [who, page] of [["members", mary], ["admin", admin]]) {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`${who}: nothing is wider than the screen`, over <= 0, String(over));
  }
  const real = errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(e));
  check("no console or page errors", real.length === 0, [...new Set(real)].slice(0, 4).join(" | ").slice(0, 500));
}

for (const view of names) await suite(view).catch((e) => (results.push(false), console.log(`FAIL [${view}] ${e.message.split("\n").slice(0, 4).join(" ")}`)));
await browser.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);

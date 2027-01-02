// scripts/e2e-ministry.mjs — service forms, question box, class book and lesson notebook from end to end: made, used,
// shared, refused to strangers, kept offline, deleted. Laptop + Android at the same time; the real migrations and row level
// security run in memory behind the server (scripts/e2e-mock-ministry.mjs):
//   NODE_OPTIONS="--import ./scripts/e2e-mock-ai.mjs" GOOGLE_GENERATIVE_AI_API_KEY=test npx next start -p 3100
// On the real site: BASE_URL=https://… E2E_LIVE=1 SUPABASE_SERVICE_ROLE_KEY=… (from the environment, never typed here). Temporary
// accounts are made for the run; at the end they and every row of theirs are deleted, and counted again: nothing may be left.
// Before the newest migration is run (server with E2E_OLD_TABLES=1): E2E_ONLY=old.
//   NEXT_PUBLIC_SUPABASE_URL=… [E2E_VIEWPORT=laptop|android] [E2E_ONLY=forms|saraha|classes|lessons] [E2E_OUT=dir] node scripts/e2e-ministry.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";
import { ministryTables } from "./e2e-mock-ministry.mjs";

const BASE = process.env.BASE_URL || "http://localhost:3100";
const OUT = process.env.E2E_OUT;
const REF = /https:\/\/([^.]+)\./.exec(process.env.NEXT_PUBLIC_SUPABASE_URL || "")?.[1];
if (!REF) throw new Error("NEXT_PUBLIC_SUPABASE_URL is needed");
const ar = JSON.parse(fs.readFileSync("messages/ar.json", "utf8"));
const { Forms: F, Saraha: S, ClassRoom: C, Lessons: L } = ar;
/** A message with its values; what is left open matches anything. */
const say = (text, values = {}) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{(\w+)\\\}/g, (_, k) => (k in values ? String(values[k]) : ".*")));
const VIEWS = { laptop: { viewport: { width: 1440, height: 900 } }, android: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } };
const views = process.env.E2E_VIEWPORT ? [process.env.E2E_VIEWPORT] : Object.keys(VIEWS);
const executablePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && fs.existsSync(p));
if (!process.env.E2E_LIVE) setTimeout(() => (console.error("timeout"), process.exit(2)), 170_000).unref(); // a live run always reaches its clean-up
const browser = await chromium.launch({ executablePath, headless: true });
const results = [];
const LIVE = !!process.env.E2E_LIVE;
const made = []; // the temporary accounts of a live run
const supabase = async (path, { key = process.env.SUPABASE_SERVICE_ROLE_KEY, ...init } = {}) => {
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}${path}`, { ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...init.headers } });
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path.split("?")[0]}: ${res.status} ${(await res.text()).slice(0, 160)}`);
  return res;
};
async function realSession(name, email) {
  const password = crypto.randomUUID() + "aA1!";
  const user = await (await supabase("/auth/v1/admin/users", { method: "POST", body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: name } }) })).json();
  made.push(user.id);
  return (await supabase("/auth/v1/token?grant_type=password", { key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, method: "POST", body: JSON.stringify({ email, password }) })).json();
}
/** Deletes what the accounts of this run own, then the accounts, and returns what is still there. */
async function cleanUp() {
  const own = { saraha_messages: "servant_id", saraha_links: "user_id", church_forms: "user_id", lesson_notes: "user_id", class_rooms: "owner_id", community_posts: "user_id", profiles: "id" };
  const left = [];
  const ids = `in.(${made.join(",")})`;
  const forms = await (await supabase(`/rest/v1/church_forms?select=id&user_id=${ids}`)).json();
  if (forms.length) await supabase(`/rest/v1/church_form_responses?form_id=in.(${forms.map((x) => x.id).join(",")})`, { method: "DELETE" });
  for (const [table, column] of Object.entries(own)) {
    try {
      await supabase(`/rest/v1/${table}?${column}=${ids}`, { method: "DELETE" });
      left.push(...(await (await supabase(`/rest/v1/${table}?select=${column}&${column}=${ids}`)).json()).map(() => table));
    } catch (e) {
      if (!/404/.test(e.message)) left.push(e.message);
    }
  }
  for (const id of made) await supabase(`/auth/v1/admin/users/${id}`, { method: "DELETE" }).catch((e) => left.push(e.message));
  return left;
}
const run = Date.now().toString(36).slice(-5);
// Accounts and addresses of this run alone: the server keeps what an earlier run left.
const first = Math.floor(Math.random() * 60_000) * 1000;
let account = 0;

function bench(view, part) {
  const errors = [];
  const offline = new Set();
  const check = (what, ok, detail = "") => {
    results.push(!!ok);
    console.log(`${ok ? "PASS" : "FAIL"} [${view} ${part}] ${what}${detail && !ok ? ` — ${detail}` : ""}`);
  };
  const open = async (name, email = `s${++account}-${run}@example.com`) => {
    const n = ++account;
    const context = await browser.newContext({ ...VIEWS[view], locale: "ar-EG", serviceWorkers: "block", acceptDownloads: true, ...(!LIVE && { extraHTTPHeaders: { "x-forwarded-for": `10.${(first / 1000) >> 8}.${(first / 1000) & 255}.${n}` } }) });
    await context.addInitScript(() => {
      if (location.protocol === "about:") return;
      localStorage.setItem("eagle_verse", "false");
      window.print = () => (window.printed = (window.printed ?? 0) + 1);
      Object.defineProperty(navigator, "share", { value: undefined });
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async (s) => void (window.copied = s) } });
    });
    if (name && LIVE) {
      const session = await realSession(name, `e2e-${email}`);
      const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
      const parts = value.match(/.{1,3180}/g);
      await context.addCookies(parts.map((v, i) => ({ name: `sb-${REF}-auth-token${parts.length > 1 ? `.${i}` : ""}`, value: v, url: BASE })));
    } else if (name) {
      const id = `00000000-0000-4000-8000-${String(700_000_000 + first + n).padStart(12, "0")}`;
      const user = { id, aud: "authenticated", role: "authenticated", email, user_metadata: { full_name: name }, app_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const access_token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: id, role: "authenticated", exp, email, name })}.e2e`;
      await context.addCookies([{ name: `sb-${REF}-auth-token`, value: `base64-${b64({ access_token, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "e2e", user })}`, url: BASE }]);
      // The lessons go straight from the browser to Supabase: the same tables answer here.
      await context.route(`https://${REF}.supabase.co/**`, async (route) => {
        const r = route.request();
        const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "content-type": "application/json" };
        if (offline.has(context)) return route.abort(); // a route answers even when the context is offline
        if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
        if (!/rest\/v1\/lesson_notes/.test(r.url())) return route.fulfill({ status: 200, headers, body: JSON.stringify(/\/auth\/v1\/user/.test(r.url()) ? user : []) });
        const res = await ministryTables(r.url(), { method: r.method(), body: r.postData() }, new Headers(r.headers()));
        return route.fulfill({ status: res.status, headers, body: await res.text() });
      });
    }
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    page.on("pageerror", (e) => !/reading 'waiting'/.test(e.message) && errors.push(e.message));
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/_vercel|onesignal|Service Worker registration blocked|ERR_INTERNET_DISCONNECTED|status of (?:401|404|409|422)|ERR_FAILED/i.test(m.text()) && errors.push(`${new URL(page.url()).pathname}: ${m.text()}`));
    return page;
  };
  const setOffline = async (page, on) => {
    if (on) offline.add(page.context());
    else offline.delete(page.context());
    await page.context().setOffline(on);
  };
  const go = async (page, path) => {
    await page.goto(BASE + path);
    await page.waitForFunction(() => !document.querySelector('[hidden][id^="S:"]'));
  };
  const button = (scope, name) => scope.getByRole("button", { name: typeof name === "string" ? say(name) : name });
  const shot = async (page, what) => {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (wide > 0) check(`${what}: nothing wider than the screen`, false, `${wide}px`);
    if (OUT) await page.screenshot({ path: `${OUT}/${view}-${what}.png`, fullPage: true });
  };
  return { check, open, go, button, shot, setOffline, errors };
}

const PARTS = {
  async forms(view) {
    const { check, open, go, button, shot, errors } = bench(view, "forms");
    const servant = await open("مينا");
    await go(servant, "/forms");
    await button(servant, F.createYourFirstForm).click();
    await button(servant, F.templates.trip).click();
    await servant.getByLabel(say(F.formTitle)).fill(`رحلة الأديرة ${run}`);
    await button(servant, F.addQuestion).click();
    await button(servant, F.createForm).click();
    await servant.getByText(F.wrong.required).first().waitFor();
    check("a question without words is refused, and named", true);
    const last = servant.getByTestId("question-editor").last();
    await last.getByRole("textbox").first().fill("نوع الغرفة");
    await last.getByRole("combobox").selectOption("multiple_choice");
    await last.getByLabel(say(F.options)).fill("فردي\nمزدوج");
    await shot(servant, "forms-editor");
    await button(servant, F.createForm).click();
    await servant.getByText(F.noResponsesYet).waitFor();
    const link = new URL(await servant.getByRole("link", { name: F.openForm }).getAttribute("href"), BASE).pathname;
    check("the form is made from a template and opens with its link", /^\/forms\/[0-9a-f-]{36}$/.test(link), link);

    const guest = await open(null);
    await go(guest, "/forms");
    await guest.getByLabel(say(F.formLink)).fill("كلام");
    await button(guest, F.openForm).click();
    await guest.getByText(F.wrongLink).waitFor();
    await guest.getByLabel(say(F.formLink)).fill(BASE + link);
    await button(guest, F.openForm).click();
    await guest.waitForURL(`**${link}`);
    await button(guest, F.submit).waitFor();
    await shot(guest, "forms-fill");
    await button(guest, F.submit).click();
    check("an empty form names what is missing and goes there", (await guest.getByText(F.wrong.required).count()) >= 3 && (await guest.evaluate(() => document.activeElement?.tagName === "INPUT")));
    await guest.getByLabel(say(F.q.name)).fill("بيشوي سمير");
    await guest.getByLabel(say(F.q.phone)).fill("12345");
    await guest.getByLabel(say(F.q.seats)).fill("٣");
    await button(guest, F.submit).click();
    await guest.getByText(F.wrong.phone).waitFor();
    check("a wrong telephone number is refused", true);
    await guest.reload();
    check("what was written survives a reload", (await guest.getByLabel(say(F.q.name)).inputValue()) === "بيشوي سمير");
    await guest.getByLabel(say(F.q.phone)).fill("٠١٠٠ ١٢٣ ٤٥٦٧");
    await guest.getByText("مزدوج").click();
    await button(guest, F.submit).click();
    const receipt = await guest.getByTestId("receipt-number").innerText();
    await shot(guest, "forms-receipt");
    await guest.reload();
    check("a receipt, still there after a reload: nobody sends twice by mistake", (await guest.getByTestId("receipt-number").innerText()) === receipt && receipt.length >= 6, receipt);

    await button(servant, F.refresh).click();
    const answer = servant.getByTestId("form-answer");
    await answer.waitFor();
    check("the servant reads the answer, the number in Western digits", (await answer.innerText()).includes("01001234567") && (await answer.innerText()).includes(receipt));
    await answer.getByRole("combobox").selectOption("accepted");
    await servant.reload();
    await button(servant, `رحلة الأديرة ${run}`).first().click();
    await answer.waitFor();
    check("the status stays", (await answer.getByRole("combobox").inputValue()) === "accepted");
    await servant.getByRole("searchbox").fill("حد تاني");
    check("the search leaves out the others", (await answer.count()) === 0);
    await servant.getByRole("searchbox").fill("بيشوى");
    await answer.waitFor();
    const [file] = await Promise.all([servant.waitForEvent("download"), button(servant, F.exportExcel).click()]);
    const csv = fs.readFileSync(await file.path(), "utf8");
    check("the file for Excel has the answers and the Arabic mark", csv.startsWith("\ufeff") && csv.includes("بيشوي سمير") && csv.includes(F.statuses.accepted));
    await button(servant, F.print).click();
    check("printing is asked for", await servant.waitForFunction(() => window.printed === 1).then(() => true));
    await button(servant, F.summary).click();
    await servant.getByText("مزدوج").waitFor();
    await shot(servant, "forms-summary");
    await servant.locator("summary").filter({ hasText: say(F.supervisorsN) }).click();
    await servant.getByLabel(say(F.servantSEMail)).fill(`helper-${view}-${run}@example.com`);
    await button(servant, F.addSupervisor).click();
    await servant.getByText(say(F.adminAdded)).first().waitFor();

    const helper = await open("مريم", `helper-${view}-${run}@example.com`);
    await go(helper, "/forms");
    await button(helper, `رحلة الأديرة ${run}`).first().click();
    await helper.getByTestId("form-answer").waitFor();
    check("the supervisor reads the answers but has no way to delete the form", (await button(helper, F.closeForm).count()) === 0);
    const stranger = await open("غريب");
    const id = link.split("/").at(-1);
    const seen = await stranger.goto(`${BASE}/forms`).then(() => stranger.evaluate((i) => fetch(`/api/forms?id=${i}`).then((r) => r.json()), id));
    const tried = await stranger.evaluate((i) => fetch("/api/forms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "delete_form", formId: i }) }).then((r) => r.status), id);
    check("a stranger sees no answers and deletes nothing", seen.responses.length === 0 && tried >= 400, `${seen.responses.length} ${tried}`);

    await button(servant, F.closeForm).click();
    await servant.getByText(F.formClosed).first().waitFor();
    const late = await open(null);
    await go(late, link);
    check("a closed form says so", await late.getByText(F.closedTitle).first().waitFor().then(() => true, () => false));
    await button(servant, new RegExp(`^${F.delete}$`)).click();
    await button(servant.getByRole("dialog"), F.delete).click();
    await servant.getByText(F.youHaveNoFormsYet).waitFor();
    check("the form is deleted", true);
    check("no errors in the console", !errors.length, errors.slice(0, 3).join(" | "));
  },

  async saraha(view) {
    const { check, open, go, button, shot, errors } = bench(view, "saraha");
    const slug = `box-${view}-${run}`;
    const servant = await open("مينا");
    await go(servant, "/saraha");
    await button(servant, S.createYourFirstLink).click();
    await servant.getByLabel(say(S.boxTitle)).fill("أسئلة ثانوي");
    await servant.getByLabel(say(S.slug)).fill(slug);
    await button(servant, S.looks["monastery-candle"]).click();
    await shot(servant, "saraha-new");
    await button(servant, S.createTheLink).click();
    await servant.getByTestId("saraha-box").waitFor();
    await button(servant, S.copyLinkToShare).click();
    check("the copied link opens the box", (await servant.evaluate(() => window.copied)) === `${BASE}/saraha/${slug}`);

    const guest = await open(null);
    await go(guest, `/saraha/${slug}`);
    const write = async (page, text) => {
      if (await button(page, S.sendAnotherQuestion).count()) await button(page, S.sendAnotherQuestion).click();
      await page.getByLabel(say(S.writeYourQuestionHere)).fill(text);
      await button(page, S.sendAnonymously).click();
    };
    await guest.getByText("أسئلة ثانوي").first().waitFor();
    await shot(guest, "saraha-ask");
    await write(guest, "إزاي أواظب على الصلاة؟");
    await guest.getByTestId("saraha-sent").waitFor();
    await write(guest, "سؤال خاص بيني وبينك");
    await guest.getByTestId("saraha-sent").waitFor();
    await write(guest, "إنت غبي ومتخلف");
    await guest.getByText(S.blockedWords).first().waitFor();
    check("abuse is refused with the reason, the text is kept", (await guest.getByLabel(say(S.writeYourQuestionHere)).inputValue()).includes("غبي"));
    await guest.getByLabel(say(S.writeYourQuestionHere)).fill("أنا تعبان ومش عايز أعيش، نفسي أموت");
    await guest.getByRole("switch").click();
    await guest.getByLabel(S.yourName, { exact: true }).fill("مارك");
    await button(guest, S.sendSigned).click();
    check("a cry for help arrives and is answered with people to call", await guest.getByTestId("care-card").locator('a[href="tel:16328"]').waitFor().then(() => true));

    await button(servant, S.refresh).click();
    const message = (text) => servant.getByTestId("saraha-message").filter({ hasText: text });
    await message("نفسي أموت").waitFor();
    check("the inbox has three messages; only the signed one has a name", (await servant.getByTestId("saraha-message").count()) === 3 && (await message("نفسي أموت").innerText()).includes("مارك") && (await message("أواظب").innerText()).includes(S.unnamed));
    const reply = async (question, answer, how) => {
      await button(message(question), new RegExp(`${S.answer}$`)).click();
      await servant.getByLabel(S.yourAnswer).fill(answer);
      await button(message(question), how).click();
      await message(question).waitFor({ state: "detached" });
    };
    await reply("أواظب", "ابدأ بصلاة قصيرة ثابتة كل يوم.", S.answerInPublic);
    await reply("سؤال خاص", "نتكلم بعد القداس.", S.answerInPrivate);
    await button(servant, S.views.answered).click();
    await shot(servant, "saraha-inbox");
    await button(message("أواظب"), S.asPicture).click();
    await servant.getByRole("dialog").locator("canvas").first().waitFor();
    check("the answer opens in the picture studio", true);
    await servant.keyboard.press("Escape");

    await guest.reload();
    await guest.getByText("نتكلم بعد القداس.").waitFor();
    check("the sender finds the private answer on the same device", true);
    const other = await open(null);
    await go(other, `/saraha/${slug}`);
    await other.getByTestId("saraha-public").waitFor();
    const all = await other.evaluate(() => document.body.innerText);
    check("others see the public answer only", all.includes("ابدأ بصلاة قصيرة") && !all.includes("بعد القداس") && !all.includes("سؤال خاص") && !all.includes("مارك"));

    await button(servant, S.views.waiting).click();
    await button(message("نفسي أموت"), S.moreActions).click();
    await servant.getByRole("menuitem", { name: S.blockSender }).click();
    await button(servant.getByRole("dialog"), S.blockSender).click();
    await servant.getByText(S.blocked).first().waitFor();
    await write(guest, "رسالة بعد الحظر");
    await guest.getByTestId("saraha-sent").waitFor();
    await button(servant, S.refresh).click();
    await servant.waitForTimeout(800);
    check("nothing more arrives from a blocked device", (await message("بعد الحظر").count()) === 0);
    await write(other, "سؤال من جهاز تاني");
    await other.getByTestId("saraha-sent").waitFor();
    await button(servant, S.refresh).click();
    await message("جهاز تاني").waitFor();
    await button(message("جهاز تاني"), S.moreActions).click();
    await servant.getByRole("menuitem", { name: S.report }).click();
    await button(servant.getByRole("dialog"), S.report).click();
    await servant.getByText(S.reported).first().waitFor();
    await button(servant, S.views.archived).click();
    await button(message("جهاز تاني"), S.moreActions).click();
    await servant.getByRole("menuitem", { name: S.deleteMessage }).click();
    await button(servant.getByRole("dialog"), S.deleteMessage).click();
    await message("جهاز تاني").waitFor({ state: "detached" });
    check("a message is reported, goes to the archive and is deleted", true);
    await button(servant, S.pause).click();
    await servant.getByText(S.paused).first().waitFor();
    await go(other, `/saraha/${slug}`);
    check("a paused box is closed to writing", (await other.getByLabel(say(S.writeYourQuestionHere)).count()) === 0);
    await button(servant, S.deleteBox).click();
    await button(servant.getByRole("dialog"), S.deleteBox).click();
    await servant.getByText(S.youHaveNoLinksYet).waitFor();
    check("the box is deleted", true);
    check("no errors in the console", !errors.length, errors.slice(0, 3).join(" | "));
  },

  async classes(view) {
    const { check, open, go, button, shot, setOffline, errors } = bench(view, "classes");
    const servant = await open("مينا");
    await go(servant, "/class-coordinator");
    await servant.getByLabel(say(C.className)).fill("تانية ابتدائي");
    await button(servant, C.createClass).click();
    await button(servant, C.addMany).click();
    await servant.getByLabel(say(C.pasteNames)).fill("1- أبانوب مجدي 01001234567\n2- بولا عماد\nجورج سامي ٠١١٢٣٤٥٦٧٨٩");
    await button(servant, C.addN).click();
    await servant.getByTestId("member").nth(2).waitFor();
    check("a pasted list becomes members with their numbers", (await servant.getByTestId("member").first().innerText()).includes("01001234567"));
    await button(servant, say(C.editName, { name: "بولا عماد" })).click();
    await servant.getByLabel(say(C.parentPhone)).fill("123");
    await button(servant.getByRole("dialog"), new RegExp(`^${C.save}$`)).click();
    await servant.getByText(C.wrongPhone).waitFor();
    await servant.getByLabel(say(C.parentPhone)).fill("01551234567");
    await button(servant.getByRole("dialog"), new RegExp(`^${C.save}$`)).click();
    await shot(servant, "class-roster");
    const tab = (id) => button(servant, id === "followUp" ? /^الافتقاد/ : C.tabs[id]).first().click();
    await tab("attendance");
    const row = (name) => servant.getByTestId("attendance-row").filter({ hasText: name });
    await button(row("بولا"), C.marks.a).click();
    await button(servant, C.restPresent).click();
    const totals = await servant.getByTestId("day-totals").innerText();
    check("two taps mark the class: one absent, the rest here", (await servant.locator('[data-testid="attendance-row"] [aria-pressed="true"]').count()) === 3 && /67|٦٧/.test(totals), totals);
    await shot(servant, "class-attendance");
    await tab("followUp");
    const absent = servant.getByTestId("follow-up");
    await absent.waitFor();
    check("the absent member waits for a call, with the parent's WhatsApp", (await absent.count()) === 1 && (await absent.locator('a[href="https://wa.me/201551234567"]').count()) === 1);
    await shot(servant, "class-follow-up");
    await button(absent, C.did.call).click();
    await servant.getByLabel(say(C.whatHappened)).fill("كان تعبان، هييجي الأسبوع الجاي.");
    await button(servant.getByRole("dialog"), new RegExp(`^${C.save}$`)).click();
    await servant.getByText(C.queueEmpty).waitFor();
    check("a logged call takes the name off the list", await servant.getByText("كان تعبان").isVisible());
    await tab("points");
    await button(servant.getByTestId("points-row").filter({ hasText: "جورج" }), say(C.givePoints)).click();
    check("points move a member up", (await servant.getByTestId("points-row").first().innerText()).includes("جورج"));
    await tab("notices");
    await servant.getByLabel(say(C.noticeText)).fill("رحلة يوم الجمعة الساعة ٨");
    await button(servant, new RegExp(`^${C.add}$`)).click();
    await button(servant, C.shareNotice).click();
    check("a notice is copied for the parents", await servant.waitForFunction(() => window.copied?.includes("رحلة يوم الجمعة")).then(() => true));
    await tab("reports");
    await servant.getByTestId("report").waitFor();
    await shot(servant, "class-report");
    const [file] = await Promise.all([servant.waitForEvent("download"), button(servant, C.saveExcel).click()]);
    check("the report saves for Excel", fs.readFileSync(await file.path(), "utf8").includes("بولا عماد"));
    await tab("rota");
    await servant.getByLabel(say(C.servantName)).first().fill("مينا، مريم، بيتر");
    await button(servant, new RegExp(`^${C.add}$`)).click();
    await button(servant, C.makeRota).click();
    await servant.getByTestId("rota-week").nth(7).waitFor();
    await shot(servant, "class-rota");
    check("the rota covers eight weeks", (await servant.getByTestId("rota-week").count()) === 8);
    await servant.locator('[data-testid="sync"][data-state="saved"]').waitFor();
    await servant.waitForTimeout(2500);
    await servant.locator('[data-testid="sync"][data-state="saved"]').waitFor();

    await button(servant, C.classSettings).click();
    const mail = `h-${view}-${run}@example.com`;
    await servant.getByLabel(say(C.servantEmail)).fill(mail);
    await button(servant.getByRole("dialog"), new RegExp(`^${C.add}$`)).click();
    await servant.keyboard.press("Escape");
    await servant.waitForResponse((r) => r.url().includes("/api/class-rooms") && r.request().method() === "PUT" && r.ok());
    const helper = await open("مريم", mail);
    await go(helper, "/class-coordinator");
    await button(helper, C.tabs.roster).first().click();
    await helper.getByTestId("member").nth(2).waitFor();
    // Both write without seeing each other: nothing is lost.
    await setOffline(servant, true);
    await tab("attendance");
    await button(row("أبانوب"), C.marks.l).click();
    await button(helper, C.addMember).click();
    await helper.getByLabel(say(C.name), { exact: false }).first().fill("دميانة نبيل");
    await Promise.all([helper.waitForResponse((r) => r.request().method() === "PUT" && r.ok()), button(helper.getByRole("dialog"), new RegExp(`^${C.save}$`)).click()]);
    await servant.locator('[data-testid="sync"][data-state="offline"]').waitFor();
    check("without a connection the class still works and says so", (await button(row("أبانوب"), C.marks.l).getAttribute("aria-pressed")) === "true");
    await setOffline(servant, false);
    await row("دميانة").waitFor();
    await helper.waitForTimeout(3000);
    await helper.reload();
    await button(helper, C.tabs.attendance).first().click();
    const hers = helper.getByTestId("attendance-row").filter({ hasText: "أبانوب" });
    await helper.waitForFunction(() => document.querySelector('[data-testid="sync"]')?.getAttribute("data-state") === "saved");
    check("both changes meet on both devices", (await button(hers, C.marks.l).getAttribute("aria-pressed")) === "true");
    await button(helper, C.classSettings).click();
    check("a helper cannot delete the class", (await button(helper.getByRole("dialog"), C.deleteClass).count()) === 0);
    const stranger = await open("غريب");
    await stranger.goto(`${BASE}/class-coordinator`);
    check("a stranger sees no class", (await stranger.evaluate(() => fetch("/api/class-rooms").then((r) => r.json()))).rooms.length === 0);
    const visitor = await open(null);
    await go(visitor, "/class-coordinator");
    await visitor.getByLabel(say(C.className)).waitFor();
    check("a visitor gets none and is refused", (await visitor.evaluate(() => fetch("/api/class-rooms").then((r) => r.status))) === 401);

    await button(servant, C.classSettings).click();
    await button(servant.getByRole("dialog"), C.deleteClass).click();
    await button(servant.getByRole("dialog"), C.deleteClass).click();
    await servant.getByText(C.firstClass).waitFor();
    check("the owner deletes the class", true);
    check("no errors in the console", !errors.length, errors.slice(0, 3).join(" | "));
  },

  async lessons(view) {
    const { check, open, go, button, shot, setOffline, errors } = bench(view, "lessons");
    const servant = await open("مينا");
    await servant.addInitScript(() => {
      if (!localStorage.getItem("seeded")) {
        localStorage.setItem("seeded", "1");
        localStorage.setItem("prep_draft_title", "مسودة قديمة");
        localStorage.setItem("prep_draft_content", "كلام من النوتة القديمة");
      }
    });
    await go(servant, "/preparation");
    await servant.getByTestId("lesson").filter({ hasText: "مسودة قديمة" }).waitFor();
    check("the draft of the older notebook is brought over", (await servant.evaluate(() => localStorage.getItem("prep_draft_content"))) === null);
    await button(servant, L.newLesson).click();
    await servant.getByLabel(say(L.title)).first().fill(`السامري الصالح ${run}`);
    await servant.getByLabel(say(L.audience)).fill("تالتة ابتدائي");
    await servant.getByLabel(say(L.date)).fill("2027-04-02");
    check("the season comes from the date", (await servant.getByLabel(say(L.season)).inputValue()).length > 3);
    await servant.getByLabel(say(L.folder)).fill("دروس السنة");
    await servant.getByLabel(say(L.tags)).fill("محبة، أمثال");
    await servant.getByLabel(say(L.parts.goal)).fill("نحب كل إنسان زي ما المسيح حبنا.");
    await button(servant, L.fromBible).first().click();
    const book = servant.getByLabel(L.book, { exact: true });
    await book.waitFor();
    await book.selectOption({ label: await book.locator("option").filter({ hasText: /لوقا/ }).first().innerText() });
    await servant.getByLabel(L.chapter, { exact: true }).selectOption("10");
    await servant.getByTestId("verse-list").getByRole("button").nth(29).click();
    await servant.getByTestId("verse-list").getByRole("button").nth(30).click();
    await shot(servant, "lesson-verses");
    await button(servant, L.addVerses).click();
    const verse = await servant.getByLabel(say(L.parts.verse)).inputValue();
    check("the verse comes with its words and reference", /^«.{40,}» \(.*لوقا 10: 30-31\)$/s.test(verse), verse.slice(-40));
    await button(servant, L.fromFathers).click();
    await servant.getByRole("dialog").getByRole("searchbox").waitFor();
    await servant.getByRole("dialog").locator("li button, [data-testid='quote'] button").first().click();
    const quote = await servant.getByLabel(say(L.parts.quote), { exact: false }).first().inputValue();
    check("a saying comes with its author", /^«.+» \(.+\)$/s.test(quote), quote.slice(0, 60));
    await servant.getByLabel(say(L.parts.body)).fill("١. إنسان وقع بين لصوص.\n٢. مين قريبي؟");
    await servant.getByLabel(say(L.ownNotes)).fill("سر: أسأل عن بولا");
    await shot(servant, "lesson-editor");
    await servant.locator('[data-testid="sync"][data-state="saved"]').waitFor();
    await setOffline(servant, true);
    await servant.getByLabel(say(L.parts.application)).fill("نخدم حد الأسبوع ده.");
    await servant.waitForTimeout(3000);
    check("writing goes on without a connection", (await servant.getByTestId("sync").getAttribute("data-state")) === "offline");
    await setOffline(servant, false);
    await servant.locator('[data-testid="sync"][data-state="saved"]').waitFor();
    await button(servant, L.print).click();
    await servant.emulateMedia({ media: "print" });
    const paper = await servant.evaluate(() => document.body.innerText);
    check("the paper has the lesson alone", paper.includes("نخدم حد الأسبوع ده") && !paper.includes("سر: أسأل") && !paper.includes(L.ai), paper.slice(0, 120));
    if (OUT) await servant.screenshot({ path: `${OUT}/${view}-lesson-paper.png`, fullPage: true });
    await servant.emulateMedia({ media: null });
    await button(servant, L.share).click();
    await servant.waitForFunction(() => window.copied?.includes("/preparation/view#"));
    const link = (await servant.evaluate(() => window.copied)).match(/https?:\S+/)[0];
    const reader = await open(null);
    await reader.goto(link);
    await reader.getByTestId("lesson-sheet").waitFor();
    const read = await reader.evaluate(() => document.body.innerText);
    check("the link opens the lesson without an account, without the private notes", read.includes("السامري الصالح") && read.includes("نخدم حد") && !read.includes("سر: أسأل"));
    await shot(reader, "lesson-shared");
    await button(reader, L.keepCopy).click();
    await reader.waitForURL("**/preparation");
    await reader.getByTestId("lesson").filter({ hasText: "السامري" }).waitFor();
    check("whoever reads it may keep a copy", true);
    await reader.goto(`${BASE}/preparation/view#broken`);
    await reader.reload();
    await reader.getByText(L.brokenLink).waitFor();
    const [file] = await Promise.all([servant.waitForEvent("download"), button(servant, /Word/).click()]);
    check("the lesson saves for Word", file.suggestedFilename().endsWith(".docx"));
    await button(servant, L.ai).click();
    await button(servant.getByRole("dialog"), ar.Lesson.generate).click();
    await servant.getByText(L.aiDone).first().waitFor({ timeout: 60_000 }); // a real answer takes about 20 s
    await button(servant, new RegExp(`^${L.undo}$`)).click();
    await servant.waitForFunction((t) => [...document.querySelectorAll("textarea")].some((x) => x.value.includes(t)), "مين قريبي");
    check("the AI draft can be taken back", true);
    await button(servant, L.allLessons).click();
    await servant.getByRole("searchbox").fill("السامرى");
    check("the search finds it in any spelling", (await servant.getByTestId("lesson").count()) === 1);
    await servant.getByRole("searchbox").fill("");
    await servant.getByLabel(L.folder, { exact: true }).selectOption("دروس السنة");
    await shot(servant, "lesson-list");
    check("the folder keeps its own", (await servant.getByTestId("lesson").count()) === 1);
    await button(servant, say(L.deleteName, { title: `السامري الصالح ${run}` })).click();
    await servant.waitForTimeout(3500);
    await servant.reload();
    await servant.locator('[data-testid="sync"][data-state="saved"]').waitFor();
    check("a deleted lesson does not come back from the account", (await servant.getByTestId("lesson").filter({ hasText: "السامري" }).count()) === 0);
    check("no errors in the console", !errors.length, errors.slice(0, 3).join(" | "));
  },
};

/** The site on the day it is published, before the owner runs the migration: what worked keeps working, the rest says so. */
PARTS.old = async (view) => {
  const { check, open, go, button, errors } = bench(view, "old");
  const slug = `old-${view}-${run}`;
  const servant = await open("مينا");
  await go(servant, "/saraha");
  await button(servant, S.createYourFirstLink).click();
  await servant.getByLabel(say(S.boxTitle)).fill("أسئلة");
  await servant.getByLabel(say(S.slug)).fill(slug);
  await button(servant, S.createTheLink).click();
  await servant.getByTestId("saraha-box").waitFor();
  const guest = await open(null);
  await go(guest, `/saraha/${slug}`);
  await guest.getByLabel(say(S.writeYourQuestionHere)).fill("سؤال قديم");
  await guest.getByRole("switch").click();
  await guest.getByLabel(S.yourName, { exact: true }).fill("مارك");
  await button(guest, S.sendSigned).click();
  await guest.getByTestId("saraha-sent").waitFor();
  await button(servant, S.refresh).click();
  const message = servant.getByTestId("saraha-message");
  await message.waitFor();
  check("questions arrive, the name with them", (await message.innerText()).includes("مارك"));
  await button(message, new RegExp(`${S.answer}$`)).click();
  await servant.getByLabel(S.yourAnswer).fill("رد");
  await button(message, S.answerInPrivate).click();
  await message.waitFor({ state: "detached" });
  check("and can be answered", true);

  await go(servant, "/forms");
  await button(servant, F.createYourFirstForm).click();
  await button(servant, F.templates.opinion).click();
  await servant.getByLabel(say(F.formTitle)).fill(`رأيك ${run}`);
  await button(servant, F.createForm).click();
  await servant.getByText(F.noResponsesYet).waitFor();
  const id = (await servant.getByRole("link", { name: F.openForm }).getAttribute("href")).split("/").at(-1);
  const form = await guest.evaluate((i) => fetch(`/api/forms?id=${i}`).then((r) => r.json()), id);
  const answers = Object.fromEntries((form.form.schema ?? form.form.questions ?? form.form.fields).map((q) => [q.id, q.options?.[0] ?? (q.type === "rating" ? "4" : "كلام")]));
  const sent = await guest.evaluate(([formId, a]) => fetch("/api/forms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "submit_response", formId, responses: a, answers: a }) }).then(async (r) => [r.status, await r.text()]), [id, answers]);
  await button(servant, F.refresh).click();
  check("a form is made, answered and read", await servant.getByTestId("form-answer").waitFor().then(() => true, () => false), JSON.stringify(sent));
  await go(servant, "/class-coordinator");
  await servant.getByLabel(say(C.className)).fill("فصل");
  await button(servant, C.createClass).click();
  await servant.locator('[data-testid="sync"][data-state="later"]').waitFor();
  await servant.reload();
  await servant.locator('[data-testid="sync"][data-state="later"]').waitFor();
  check("a class is kept on the device, and the page says so", await servant.getByText("فصل", { exact: true }).first().isVisible());
  const real = errors.filter((e) => !/status of 503/.test(e));
  check("no errors in the console", !real.length, real.slice(0, 3).join(" | "));
};

/** One post on the real community: it waits for the review, strangers do not see it, its author deletes it. */
PARTS.community = async (view) => {
  const { check, open, go, button, shot, errors } = bench(view, "community");
  const T = ar.Community;
  const title = `تجربة الموقع ${run}`;
  const member = await open("عضو تجربة");
  await go(member, "/community");
  await button(member, T.write).click();
  await member.locator("#post-title").fill(title);
  await member.locator("#post-body").fill("مشاركة تجريبية من فحص الموقع، وهتتحذف فورًا.");
  await button(member, new RegExp(`^${T.send}$`)).click();
  const post = member.getByTestId("community-post").filter({ hasText: title });
  await post.waitFor();
  check("a post is sent and waits for the review", await post.getByText(T.status.pending).isVisible());
  await shot(member, "community");
  const other = await open("عضو تاني");
  await go(other, "/community");
  await other.getByText(T.none).or(other.getByTestId("community-feed")).first().waitFor();
  check("another member does not see it yet", (await other.getByText(title).count()) === 0);
  check("a member has no way into the queue", (await other.evaluate(() => fetch("/api/admin/community").then((r) => r.status))) === 403);
  await button(post, T.delete).click();
  await button(member.getByRole("dialog"), T.delete).click();
  await post.waitFor({ state: "detached" });
  check("its author deletes it", true);
  const real = errors.filter((e) => !/status of 403/.test(e));
  check("no errors in the console", !real.length, real.slice(0, 3).join(" | "));
};

const parts = process.env.E2E_ONLY ? [process.env.E2E_ONLY] : ["forms", "saraha", "classes", "lessons"];
await Promise.all(
  views.flatMap((view) =>
    parts.map((part) =>
      PARTS[part](view).catch((e) => {
        results.push(false);
        console.log(`FAIL [${view} ${part}] stopped: ${e.message.replace(/class="[^"]*"/g, "").split("\n").slice(0, 30).join(" ").slice(0, 1800)}\n${/e2e-ministry\.mjs:\d+/.exec(e.stack)?.[0] ?? ""}`);
      }),
    ),
  ),
);
if (LIVE) {
  const left = await cleanUp();
  results.push(!left.length);
  console.log(`${left.length ? "FAIL" : "PASS"} [live] ${made.length} temporary accounts and all their rows are gone${left.length ? ` — ${left.join(" | ")}` : ""}`);
}
await browser.close();
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);

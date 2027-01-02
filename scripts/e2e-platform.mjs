// scripts/e2e-platform.mjs — the feedback button on every page (send, offline, draft), the inbox, the review of a quiz,
// and the servants' library (sources, prompts, Gemini, the plan and the lesson it becomes), and the three home page ideas.
//
//   node scripts/e2e-platform.mjs     (E2E_ENGINE=desktop|mobile|webkit, default desktop,mobile; BASE_URL; E2E_OUT pictures;
//                                      E2E_ONLY=part of a story's name; E2E_ADMIN=1 also the admin's pages)
//
// The answers of the site's own APIs are played here, so it writes nothing: also for the live site.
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
const json = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const axe = fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8");
let failed = 0;

const PAGES = ["/", "/bible", "/agpeya", "/al7an", "/liturgies", "/tasbeha", "/readings", "/exam", "/exam/quiz/dashboard", "/chat", "/studio", "/preparation", "/servants/library", "/forms", "/settings", "/about", "/privacy", "/community", "/saraha", "/auth/signin"];
const QUIZ = "00000000-0000-4000-8000-000000000010";
const T = (n) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;
const REVIEW = {
  title: "مسابقة عيد الميلاد",
  questions: [
    { text: "مين ولد في بيت لحم؟", choices: ["يوحنا المعمدان", "الرب يسوع", "موسى النبي", "إيليا النبي"], timeLimit: 20, correct: 0 },
    { text: "الملاك بشّر الرعاة؟", choices: ["صح", "خطأ"], timeLimit: 10, correct: 0 },
  ],
  groups: [["مار جرجس", 1500], ["مار مينا", 1000], ["الأنبا أنطونيوس والأنبا بولا أول السواح", 500]].map(([name, score], i) => ({ id: T(i), name, score, joinedAt: "" })),
  answers: [[0, 0, 0, 10], [0, 1, 0, 0], [1, 0, 1, 0], [1, 1, 0, 0], [2, 0, 1, 5], [2, 1, 0, 9]].map(([g, question, choice, time]) => ({ groupId: T(g), question, choice, time })),
  review: { questions: {}, adjustments: [] },
  revision: 0,
  history: [],
  ready: true,
};

for (const engine of (process.env.E2E_ENGINE || "desktop,mobile").split(",")) {
  const browser = engine === "webkit" ? await webkit.launch() : await chromium.launch({ executablePath });
  const story = async (name, body) => {
    if (process.env.E2E_ONLY && !name.includes(process.env.E2E_ONLY)) return;
    const context = await browser.newContext({ ...ENGINES[engine], locale: "ar-EG", serviceWorkers: "block" });
    context.setDefaultTimeout(20_000);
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
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/onesignal|interactive-widget|cross-origin isolated|ERR_FAILED|ERR_INTERNET|blocked by Playwright|preload|Failed to load resource/i.test(`${m.text()} ${m.location().url}`) && problems.push(`${m.text()} ${m.location().url}`));
    try {
      const note = await body(page, context);
      expect(!problems.length, problems.join("\n"));
      console.log(`ok   ${engine.padEnd(7)} ${name}${note ? ` — ${note}` : ""}`);
    } catch (err) {
      failed++;
      if (OUT) await page.screenshot({ path: `${OUT}/platform-fail-${engine}-${failed}.png` }).catch(() => {});
      console.log(`FAIL ${engine.padEnd(7)} ${name}\n     ${err.message.split("\n").slice(0, 6).join("\n     ")}`);
    }
    await context.close();
  };
  const shot = (page, name) => OUT && page.screenshot({ path: `${OUT}/platform-${name}-${engine}.png` });

  await story("feedback: the button is on every page, whole and at least 36 px", async (page) => {
    const missing = [];
    for (const path of PAGES) {
      await page.goto(BASE + path, { waitUntil: "domcontentloaded" });
      const button = page.getByTestId("feedback-open").first();
      const box = await button.waitFor().then(() => button.boundingBox()).catch(() => null);
      const width = page.viewportSize().width;
      if (!box || box.width < 36 || box.height < 36 || box.x < 0 || box.x + box.width > width || (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) > 0) missing.push(path);
    }
    expect(!missing.length, `missing or cut on ${missing.join(", ")}`);
    return `${PAGES.length} pages`;
  });

  await story("feedback: selected words and the place go with it; the draft stays; offline it waits", async (page, context) => {
    const sent = [];
    await context.route("**/api/site-feedback", (r) => (sent.push(r.request().postDataJSON()), r.fulfill(json({ ok: true }))));
    await page.goto(`${BASE}/bible`, { waitUntil: "load" });
    await page.locator("#reading-canvas p").first().waitFor();
    await page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector("#reading-canvas p"));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    });
    await page.getByTestId("feedback-open").first().click();
    const dialog = page.getByTestId("feedback-dialog");
    await dialog.getByRole("button", { name: "تصحيح نص / لحن / آية", pressed: true }).waitFor();
    await dialog.getByTestId("feedback-send").click();
    await dialog.getByText("اكتب ملاحظتك في كلمة أو أكتر.").waitFor();
    await dialog.getByRole("textbox").first().fill("كلمة ناقصة في الآية الأولى");
    await shot(page, "feedback");
    // Closed by mistake: the words are still there.
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await page.getByTestId("feedback-open").first().click();
    expect((await dialog.getByRole("textbox").first().inputValue()) === "كلمة ناقصة في الآية الأولى", "the draft is gone");
    await page.waitForTimeout(1600);
    await dialog.getByTestId("feedback-send").click();
    await dialog.getByText("وصلت ملاحظتك").waitFor();
    expect(sent.length === 1 && /\d/.test(sent[0].context.place ?? "") && sent[0].context.route === "/bible" && sent[0].context.viewport, `sent ${JSON.stringify(sent[0])}`);
    await page.keyboard.press("Escape");

    await context.setOffline(true);
    await page.getByTestId("feedback-open").first().click();
    await dialog.getByRole("button", { name: "اقتراح ميزة جديدة" }).click();
    await dialog.getByRole("textbox").first().fill("ملاحظة بدون نت");
    await dialog.getByRole("checkbox").uncheck();
    await dialog.getByTestId("feedback-send").click();
    await dialog.getByText("محفوظة").waitFor();
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    for (let i = 0; i < 40 && sent.length < 2; i++) await page.waitForTimeout(250);
    expect(sent.length === 2 && Object.keys(sent[1].context).length === 0, `after the connection: ${sent.length} sent`);
    return sent[0].context.place;
  });

  await story("quiz review: distribution, several right answers, a dropped question, an adjustment with a reason, save", async (page, context) => {
    let saved = null;
    await context.route(`**/api/quizzes/${QUIZ}/review`, (r) => {
      if (r.request().method() === "GET") return r.fulfill(json(saved ? { ...REVIEW, groups: REVIEW.groups.map((g, i) => ({ ...g, score: [300, 1000, 750][i] })), review: saved.review, revision: 1, history: [{ revision: 1, note: saved.note, created_at: "2027-01-02T10:00:00Z" }] } : REVIEW));
      saved = r.request().postDataJSON();
      return r.fulfill(json({ revision: 1, rows: [] }));
    });
    await page.goto(`${BASE}/exam/quiz/quiz/${QUIZ}/review`, { waitUntil: "load" });
    const questions = page.getByTestId("review-question");
    await questions.first().waitFor();
    const board = async () => (await page.getByTestId("review-board").locator("tbody tr").allInnerTexts()).map((r) => r.replace(/\s+/g, " ").trim());
    expect((await board())[0].includes("مار جرجس"), "before: the first team");
    // The key was wrong: the second answer is right as well, then only it.
    await questions.first().getByRole("button", { name: /الرب يسوع/ }).click();
    await questions.first().getByRole("button", { name: /يوحنا المعمدان/ }).click();
    expect((await board())[0].includes("مار مينا") && (await board())[0].includes("2000"), `after the key: ${await board()}`);
    await questions.nth(1).getByRole("button", { name: "إلغاء السؤال" }).click();
    expect((await board())[0].includes("1000"), `after dropping: ${await board()}`);
    await page.getByRole("button", { name: "تعديل جديد" }).click();
    await page.getByLabel("النقط").fill("300");
    const save = page.getByTestId("review-save");
    expect(await save.isDisabled(), "an adjustment without a reason can be saved");
    await page.getByLabel(/السبب/).fill("النت فصل عندهم");
    await shot(page, "review");
    await page.getByLabel(/ملاحظة على المراجعة/).fill("مفتاح الإجابة كان غلط");
    await save.click();
    await page.getByTestId("review-history").getByText("مفتاح الإجابة كان غلط").waitFor();
    expect(JSON.stringify(saved.review) === JSON.stringify({ questions: { 0: { accepted: [1] }, 1: { mode: "drop" } }, adjustments: [{ groupId: T(0), points: 300, reason: "النت فصل عندهم" }] }) && saved.revision === 0, JSON.stringify(saved));
    expect(await save.isDisabled(), "the same review can be saved again");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over <= 0, `${over} px too wide`);
  });
  await story("library: topic, age and size give sources and ten prompts; copy and open Gemini", async (page, context) => {
    if (engine !== "webkit") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await context.route(/gemini\.google\.com/, (r) => r.fulfill({ contentType: "text/html", body: "<title>Gemini</title>" }));
    await page.goto(`${BASE}/servants/library`, { waitUntil: "networkidle" });
    await page.getByLabel("موضوع الدرس").fill("درس عن الابن الضال");
    await page.getByLabel("المرحلة").selectOption("prep");
    await page.getByLabel("النوع").selectOption("girls");
    await page.getByLabel("مقاس الصورة").selectOption("A4");
    await page.getByTestId("topic-verse").getByText("لوقا 15: 20").waitFor();
    const prompts = page.getByTestId("prompt");
    expect((await prompts.count()) === 10, `${await prompts.count()} prompts`);
    expect((await page.getByTestId("resource").count()) > 2, "no sources");
    const first = prompts.first();
    await first.getByText("اقرا الأمر").click();
    const text = await first.getByTestId("prompt-text").innerText();
    expect(/prodigal son/.test(text) && /A4/.test(text) && /girls/.test(text) && /12 to 14/.test(text), text);
    await first.getByRole("button", { name: "انسخ" }).click();
    await page.getByText("الأمر اتنسخ").first().waitFor();
    const [gemini] = await Promise.all([context.waitForEvent("page"), prompts.nth(3).getByRole("link", { name: /Gemini/ }).click()]);
    await gemini.waitForLoadState();
    expect(gemini.url().startsWith("https://gemini.google.com/"), gemini.url());
    await gemini.close();
    if (engine !== "webkit") expect(/colouring page/.test(await page.evaluate(() => navigator.clipboard.readText())), "opening Gemini did not copy the prompt");
    await shot(page, "library");
    await page.getByRole("group", { name: "نوع الوسيلة" }).getByRole("button", { name: "أفلام صامتة قصيرة" }).click();
    await page.getByLabel("موضوع الدرس").fill("");
    const film = page.locator('[data-id="other-pair"]');
    await film.getByText("أسئلة المناقشة").click();
    expect((await film.getByRole("listitem").filter({ hasText: "؟" }).count()) === 2, "the questions are not those of one age");
    await shot(page, "library-films");
    await page.getByRole("group", { name: "نوع الوسيلة" }).getByRole("button", { name: "صور بالذكاء الاصطناعي" }).click();
    await page.getByTestId("gemini-guide").waitFor();
    await shot(page, "library-guide");
  });

  await story("library: the plan comes with the assistant, without it and offline, and becomes a lesson", async (page, context) => {
    let answer = json({ plan: { idea: "فكرة من المساعد", steps: ["خطوة أولى", "خطوة تانية"], questions: ["سؤال؟"], activity: "نشاط" } });
    await context.route("**/api/servants/assistant", (r) => r.fulfill(answer));
    await page.goto(`${BASE}/servants/library?q=${encodeURIComponent("الغفران")}&age=secondary`);
    const go = page.getByRole("button", { name: "جهّز لي فكرة" });
    await go.click();
    await page.getByText("فكرة من المساعد").waitFor();
    answer = json({ error: "busy" }, 503);
    await go.click();
    await page.locator('[data-testid="plan"][data-own="true"]').waitFor();
    await context.setOffline(true);
    await page.getByLabel("موضوع الدرس").fill("التنمر");
    await go.click();
    await page.getByText("فكرة لدرس «قبول الآخر والتنمر»").waitFor();
    await context.setOffline(false);
    await shot(page, "library-plan");
    await page.getByRole("button", { name: "احفظ في نوتة التحضير" }).click();
    await page.getByTestId("plan").getByRole("link", { name: "افتح النوتة" }).click();
    await page.getByTestId("lesson").filter({ hasText: "قبول الآخر والتنمر" }).getByRole("button").first().click();
    const editor = page.getByTestId("lesson-editor");
    expect(/رومية 15: 7/.test(await editor.getByLabel("النص الكتابي").inputValue()), "the verse is not in the lesson");
    await editor.getByRole("link", { name: "دوّر على وسيلة إيضاح للدرس" }).click();
    await page.waitForURL(/servants\/library\?q=/);
    await page.getByTestId("topic-verse").waitFor();
  });

  await story("concepts: the gallery, three ideas with today's content, and the time of day", async (page) => {
    await page.goto(`${BASE}/design-concepts`, { waitUntil: "networkidle" });
    await page.getByTestId("concept").nth(2).waitFor();
    expect((await page.getByTestId("concept").count()) === 3, "three ideas");
    for (const id of ["1", "2", "3"]) {
      await page.goto(`${BASE}/design-concepts/${id}?h=7`, { waitUntil: "networkidle" });
      await page.getByText("صلاة باكر").first().waitFor();
      await page.getByText("إنجيل القداس").first().waitFor();
      await page.getByRole("button", { name: "الليل" }).click();
      await page.getByText("نصف الليل").first().waitFor();
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(wide <= 1, `idea ${id} is ${wide}px too wide`);
      await page.evaluate(axe);
      const bad = await page.evaluate(() => window.axe.run({ runOnly: ["wcag2a", "wcag2aa"] }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)));
      expect(!bad.length, `idea ${id}: ${bad.join("\n")}`);
      // Asked by the page itself: the live site stops requests that do not come from a browser.
      const dead = await page.evaluate(async () => {
        const links = [...new Set([...document.querySelectorAll("main a[href^='/']")].map((a) => a.getAttribute("href")))];
        const ok = await Promise.all(links.map((h) => fetch(h, { method: "HEAD" }).then((r) => r.ok)));
        return links.length ? links.filter((_, k) => !ok[k]) : ["no links found"];
      });
      expect(!dead.length, `dead links: ${dead}`);
    }
    await page.getByRole("link", { name: "محراب النور" }).click();
    await page.waitForURL(/design-concepts\/2/);
  });

  // The admin's two pages are made on the server, which has to know the admin: start it as scripts/e2e-moderation.mjs says.
  if (process.env.E2E_ADMIN && engine !== "webkit") {
    const signIn = async (context) => {
      const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
      const user = { id: "00000000-0000-4000-8000-000000990001", aud: "authenticated", role: "authenticated", email: "admin@example.com", user_metadata: { full_name: "Admin" }, app_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const access_token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: user.id, role: "authenticated", exp, email: user.email, name: "Admin" })}.e2e`;
      await context.addCookies([{ name: `sb-${ref}-auth-token`, value: `base64-${b64({ access_token, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "e2e", user })}`, url: BASE }]);
      await context.route(`https://${ref}.supabase.co/**`, (route) => route.fulfill({ ...json(/\/auth\/v1\/user/.test(route.request().url()) ? user : []), headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } }));
    };
    await story("admin: a hymn is timed by ear, corrected, kept after a reload, and published whole only", async (page, context) => {
      await signIn(context);
      let sent = null;
      await page.route("**/api/hymn-timings", (route) => (route.request().method() === "PUT" ? ((sent = route.request().postDataJSON()), route.fulfill(json({ ok: true }))) : route.fulfill(json({}))));
      await page.goto(`${BASE}/admin/hymns`, { waitUntil: "networkidle" });
      await page.locator("main select").selectOption("ten-ouosht");
      await page.getByText("جملة جملة").click();
      const publish = page.getByRole("button", { name: "انشر للكل" });
      await page.getByTestId("hymn-play").click();
      await page.waitForFunction(() => document.querySelector("audio").currentTime > 0.5);
      const pad = page.getByRole("button", { name: /بدأت الكلمة دي/ });
      const count = Number((await pad.innerText()).match(/\/ (\d+)/)[1]);
      for (let i = 0; i < count; i++) {
        expect(await publish.isDisabled(), `it can be published after ${i} of ${count}`);
        if (i % 2) await page.keyboard.press("Space");
        else await pad.dispatchEvent("pointerdown");
        await page.waitForTimeout(400);
      }
      await page.getByRole("button", { name: "أخّر عُشر ثانية" }).last().click();
      if (OUT) await page.screenshot({ path: `${OUT}/platform-timing-${engine}.png`, fullPage: true });
      await page.reload({ waitUntil: "networkidle" });
      await page.locator("main select").selectOption("ten-ouosht");
      await publish.click();
      await page.getByText("اتنشر التوقيت").waitFor();
      expect(sent.id === "ten-ouosht" && sent.timing.exact && sent.timing.marks.length === count, `sent ${JSON.stringify(sent)}`);
      expect(sent.timing.marks.every(([a, b], k) => a < b && (!k || a >= sent.timing.marks[k - 1][1])), "the marks are out of order");
      return `${count} phrases`;
    });
    await story("admin: the feedback inbox: open a note, answer its state", async (page, context) => {
      await signIn(context);
      const item = { id: "00000000-0000-4000-8000-000000000001", created_at: new Date().toISOString(), category: "bug", status: "new", message: "الزرار مش شغال <img src=x onerror=alert(1)>", contact: "someone@example.com", has_screenshot: true, context: { route: "/bible", selection: "في البدء" } };
      const changes = [];
      await page.route("**/api/admin/site-feedback**", (route) => {
        const r = route.request();
        if (r.method() !== "GET") changes.push([r.method(), r.postDataJSON?.()]);
        if (r.url().includes("picture=")) return route.fulfill(json({ screenshot: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==" }));
        return route.fulfill(json(r.method() === "GET" ? { items: [item], more: false, count: 1 } : { ok: true }));
      });
      await page.goto(`${BASE}/admin/feedback`, { waitUntil: "networkidle" });
      const box = page.getByTestId("feedback-inbox");
      await box.getByText("<img src=x").waitFor(); // as text
      expect((await box.locator("img").count()) === 0, "the note made an element");
      await box.getByRole("button", { name: /الصورة/ }).click();
      await box.locator("img").waitFor();
      await shot(page, "inbox");
      await box.getByRole("button", { name: "اتحلّت" }).click();
      await box.waitFor({ state: "detached" });
      expect(changes[0]?.[1]?.status === "resolved", JSON.stringify(changes));
    });
  }

  await browser.close();
}
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);

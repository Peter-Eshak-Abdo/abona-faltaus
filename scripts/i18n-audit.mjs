// scripts/i18n-audit.mjs — opens every page in English (or Coptic) and lists visible Arabic text that is
// not marked as Arabic content (lang="ar"), untranslated message keys, and a wrong page direction.
//
//   npm run build && npx next start -p 3100 &
//   BASE_URL=http://localhost:3100 AUDIT_LOCALE=en node scripts/i18n-audit.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const LOCALE = process.env.AUDIT_LOCALE || "en";
const executablePath = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p) => p && fs.existsSync(p));

const ROUTES = (process.env.E2E_ROUTES?.split(",") ?? [
  "", "/3zat", "/about", "/accessibility", "/agpeya", "/al7an", "/articles", "/auth/forgot-password", "/auth/login",
  "/auth/reset-password", "/auth/signin", "/auth/signup", "/bible", "/bible/day", "/bible/favorites",
  "/calendar", "/chat", "/class-coordinator", "/daily-verse", "/exam", "/exam/exam-settings",
  "/exam/individual-questions", "/exam/quiz/dashboard", "/forms", "/icon-generator", "/liturgies", "/prayers",
  "/preparation", "/privacy", "/readings", "/review", "/saraha", "/settings", "/slides", "/synaxarium",
  "/tasbeha", "/terms", "/tranim", "/~offline", "/no-such-page",
]);

const browser = await chromium.launch({ executablePath });
const page = await (await browser.newContext({ locale: LOCALE, viewport: { width: 1280, height: 900 } })).newPage();
let bad = 0;
for (const route of ROUTES) {
  await page.goto(`${BASE}/${LOCALE}${route}`, { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(2500);
  const found = await page.evaluate(() => {
    const ARABIC = /[\u0621-\u064A]{2,}/;
    const marked = (el) => el.closest('[lang="ar"]')?.tagName !== undefined && el.closest("[lang]")?.getAttribute("lang") === "ar";
    const out = new Set();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement;
      if (!el || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) continue;
      const text = n.textContent.trim();
      if (ARABIC.test(text) && !marked(el)) out.add(text.slice(0, 80));
      else if (/^[A-Z]\w+\.[a-z]\w+(\.\w+)*$/.test(text)) out.add(`RAW KEY ${text}`);
    }
    for (const el of document.querySelectorAll("[aria-label],[title],[placeholder],[alt]"))
      for (const a of ["aria-label", "title", "placeholder", "alt"]) {
        const v = el.getAttribute(a);
        if (v && ARABIC.test(v) && !marked(el)) out.add(`[${a}] ${v.slice(0, 80)}`);
      }
    if (ARABIC.test(document.title)) out.add(`<title> ${document.title}`);
    return { dir: document.documentElement.dir, out: [...out] };
  });
  const problems = [...(found.dir === "ltr" || route === "/no-such-page" ? [] : [`html dir=${found.dir}`]), ...found.out];
  bad += problems.length;
  console.log(`${problems.length ? "✗" : "✓"} ${route || "/"} ${problems.length || ""}`);
  for (const p of problems.slice(0, Number(process.env.MAX || 12))) console.log(`    ${p}`);
}
await browser.close();
console.log(bad ? `${bad} problem(s)` : "clean");
process.exit(bad ? 1 : 0);

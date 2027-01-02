// scripts/ux-audit.mjs — visual/UX heuristics sweep (complements the strict e2e-smoke.mjs).
//
//   BASE_URL=http://localhost:3100 node scripts/ux-audit.mjs
//
// For every route × viewport (desktop 1440×900, mobile 390×844) it saves a viewport screenshot and
// reports: axe-core violations (serious/critical: names, contrast, ARIA), icon-only controls without
// an accessible name, mobile tap targets < 32px, clipped text, controls hidden under fixed/sticky
// bars, links to same-origin pages that 404. Writes ux-audit.json (+ screenshots in UX_SHOTS dir).
// Env: UX_ROUTES=/a,/b  UX_VIEWPORTS=mobile  UX_SHOTS=dir  UX_OUT=file.json
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const AXE_SOURCE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const BASE = (process.env.BASE_URL || "http://localhost:3100").replace(/\/$/, "");
const SHOTS = process.env.UX_SHOTS || "ux-shots";
const OUT = process.env.UX_OUT || "ux-audit.json";
const executablePath = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean).find((p) => fs.existsSync(p));

const ROUTES = (process.env.UX_ROUTES ||
  "/,/about,/accessibility,/agpeya,/al7an,/articles,/auth/login,/auth/signup,/bible,/bible/day,/bible/favorites,/calendar,/chat,/class-coordinator,/exam,/exam/exam-settings,/exam/individual-questions,/exam/quiz/dashboard,/forms,/icon-generator,/liturgies,/preparation,/readings,/saraha,/settings,/slides,/synaxarium,/tasbeha,/tranim,/privacy,/terms,/review,/prayers,/3zat,/en,/en/liturgies,/cop").split(",");
const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844, isMobile: true, hasTouch: true },
].filter((v) => !process.env.UX_VIEWPORTS || process.env.UX_VIEWPORTS.split(",").includes(v.name));

fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ executablePath, headless: true });
const results = [];

for (const vp of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    isMobile: !!vp.isMobile,
    hasTouch: !!vp.hasTouch,
    locale: "ar-EG",
    deviceScaleFactor: 1,
  });
  for (const route of ROUTES) {
    const page = await context.newPage();
    const entry = { route, viewport: vp.name, issues: [] };
    try {
      const res = await page.goto(BASE + route, { waitUntil: "load", timeout: 60000 });
      entry.status = res?.status();
      await page.waitForTimeout(1500);
      const file = path.join(SHOTS, `${vp.name}${route.replace(/[^\w]+/g, "_") || "_home"}.png`);
      await page.screenshot({ path: file });
      entry.screenshot = file;

      await page.addScriptTag({ content: AXE_SOURCE });
      const axe = await page.evaluate(async () => {
        const r = await window.axe.run(document, { resultTypes: ["violations"], runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "best-practice"] } });
        return r.violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => ({ id: v.id, impact: v.impact, count: v.nodes.length, sample: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) }));
      });
      for (const v of axe) entry.issues.push({ kind: `axe:${v.id}`, detail: `${v.count}× ${v.sample.join(" | ")}` });

      const heur = await page.evaluate((isMobile) => {
        const out = [];
        const visible = (el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0";
        };
        const label = (el) => (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || "").trim();
        const controls = [...document.querySelectorAll("button, a[href], [role=button], input, select, textarea")].filter(visible);
        for (const el of controls) {
          const r = el.getBoundingClientRect();
          const name = label(el) || (el.querySelector("img[alt]")?.getAttribute("alt") ?? "");
          if (!name && !["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) out.push({ kind: "unlabeled-control", detail: el.outerHTML.slice(0, 140) });
          if (isMobile && (r.width < 32 || r.height < 32) && r.top < innerHeight * 3 && !el.closest("p, li > a, .prose"))
            out.push({ kind: "small-tap-target", detail: `${Math.round(r.width)}×${Math.round(r.height)} ${name.slice(0, 40) || el.outerHTML.slice(0, 80)}` });
        }
        // Clipped text: overflow hidden + content wider than box (ignoring intentional truncate).
        for (const el of document.querySelectorAll("h1,h2,h3,p,span,button,a,li,td,label")) {
          if (!visible(el)) continue;
          const cs = getComputedStyle(el);
          if (cs.textOverflow === "ellipsis" || cs.webkitLineClamp !== "none") continue;
          // Visually hidden (sr-only) headings are clipped on purpose.
          if (cs.position === "absolute" && el.getBoundingClientRect().width <= 1) continue;
          if ((cs.overflowX === "hidden" || cs.overflow === "hidden") && el.scrollWidth > el.clientWidth + 2 && el.textContent.trim())
            out.push({ kind: "clipped-text", detail: `${el.tagName} "${el.textContent.trim().slice(0, 50)}"` });
        }
        // Controls hidden behind fixed/sticky bars at the initial scroll position.
        const bars = [...document.querySelectorAll("body *")].filter((el) => {
          const p = getComputedStyle(el).position;
          return (p === "fixed" || p === "sticky") && visible(el) && el.getBoundingClientRect().height < innerHeight * 0.5;
        });
        for (const el of controls.slice(0, 200)) {
          const r = el.getBoundingClientRect();
          if (r.top < 0 || r.bottom > innerHeight) continue;
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const top = document.elementFromPoint(cx, cy);
          if (top && !el.contains(top) && !top.contains(el) && bars.some((b) => b.contains(top) && !b.contains(el)))
            out.push({ kind: "covered-by-fixed-bar", detail: label(el).slice(0, 50) || el.outerHTML.slice(0, 80) });
        }
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) out.push({ kind: "horizontal-overflow", detail: `${document.documentElement.scrollWidth}px` });
        // Unicode tofu / legacy Coptic in Coptic-styled text.
        for (const el of document.querySelectorAll("[lang=cop], .font-coptic, .coptic")) {
          const t = el.textContent || "";
          if (/[A-Za-z`@=]{3,}/.test(t) && !/[\u2C80-\u2CFF]/.test(t)) out.push({ kind: "legacy-coptic-text", detail: t.slice(0, 60) });
        }
        const links = [...document.querySelectorAll("a[href]")].map((a) => a.href).filter((h) => h.startsWith(location.origin) && !h.includes("#"));
        return { issues: out, links: [...new Set(links)].slice(0, 80) };
      }, !!vp.isMobile);
      entry.issues.push(...heur.issues);
      entry.links = heur.links;
    } catch (err) {
      entry.issues.push({ kind: "load-error", detail: String(err).slice(0, 200) });
    }
    // de-duplicate
    const seen = new Set();
    entry.issues = entry.issues.filter((i) => {
      const k = i.kind + i.detail;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    results.push(entry);
    console.log(`${entry.issues.length ? "•" : "✓"} [${vp.name}] ${route} — ${entry.issues.length} issue(s)`);
    await page.close();
  }
  await context.close();
}

// Dead internal links (checked once each).
const allLinks = [...new Set(results.flatMap((r) => r.links ?? []))];
const dead = [];
for (const href of allLinks) {
  try {
    const r = await fetch(href, { redirect: "manual" });
    if (r.status >= 400) dead.push({ href, status: r.status });
  } catch (e) {
    dead.push({ href, status: String(e) });
  }
}
await browser.close();
fs.writeFileSync(OUT, JSON.stringify({ results, dead }, null, 2));
const byKind = {};
for (const r of results) for (const i of r.issues) byKind[i.kind] = (byKind[i.kind] ?? 0) + 1;
console.log("\nIssues by kind:", byKind, "\nDead links:", dead);

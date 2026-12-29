// scripts/make-share-images.mjs — draws public/images/og-ar.jpg and og-en.jpg (1200×630), the picture a shared link
// shows. Needs the running site for its fonts:  BASE_URL=http://localhost:3100 node scripts/make-share-images.mjs
import fs from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL || "http://localhost:3100";
const executablePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome"].find((p) => p && fs.existsSync(p));
const COPY = {
  ar: { dir: "rtl", title: "أبونا فلتاؤس السرياني", text: "الكتاب المقدس والأجبية والقداس والتسبحة والقطمارس، بالعربي والقبطي والإنجليزي" },
  en: { dir: "ltr", title: "Abouna Faltaous", text: "The Bible, Agpeya, Liturgy, Psalmody and daily readings in Arabic, Coptic and English" },
};
const browser = await chromium.launch({ executablePath, headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, serviceWorkers: "block" });
await page.goto(`${BASE}/bible`);
for (const [lang, { dir, title, text }] of Object.entries(COPY)) {
  await page.evaluate(
    async ({ lang, dir, title, text }) => {
      const own = getComputedStyle(document.documentElement).getPropertyValue(lang === "ar" ? "--font-naskh" : "--font-libre-caslon").replaceAll('"', "'");
      const face = `font-family:${own}`;
      const stars = Array.from({ length: 11 }, (_, r) => {
        const n = 10 + r * 7;
        return Array.from({ length: n }, (_, i) => {
          const a = ((i + (r % 2) / 2) / n) * Math.PI * 2;
          const [x, y, s] = [600 + (r + 1) * 72 * Math.cos(a), (r + 1) * 72 * Math.sin(a), r % 3 ? 9 : 13];
          const quiet = Math.abs(x - 600) < 480 && y > 120 && y < 520;
          return y < 44 || y > 586 || x < 44 || x > 1156 ? "" : `<path transform="translate(${x} ${y}) scale(${s / 10})" opacity="${quiet ? 0.1 : 0.6}" d="M0-10 2.700-2.700 10 0 2.700 2.700 0 10-2.700 2.700-10 0-2.700-2.700Z"/>`;
        }).join("");
      }).join("");
      document.body.innerHTML = `<div dir="${dir}" style="position:fixed;inset:0;z-index:99999;background:radial-gradient(circle at 50% 0,#1d4f86,#0f2d52 55%,#081a33);color:#fbf3df;display:flex;align-items:center;gap:56px;padding:0 84px">
        <svg style="position:absolute;inset:0" viewBox="0 0 1200 630" fill="#ecc66b">${stars}<rect x="24" y="24" width="1152" height="582" fill="none" stroke="#ecc66b" stroke-width="3"/></svg>
        <div style="position:relative;flex:none;width:330px;height:330px;border-radius:50%;outline:4px solid #ecc66b;outline-offset:8px;background:url(/images/logo.webp) center/120%"></div>
        <div style="position:relative;text-align:start">
          <div style="${face};font-weight:700;font-size:${lang === "ar" ? 78 : 80}px;line-height:1.35">${title}</div>
          <div style="margin-top:20px;color:#f3dfae;${face};font-size:${lang === "ar" ? 36 : 32}px;line-height:1.75">${text}</div>
        </div></div>`;
      await document.fonts.ready;
      await new Promise((r) => setTimeout(r, 500));
      await document.fonts.ready;
    },
    { lang, dir, title, text },
  );
  await page.screenshot({ path: `public/images/og-${lang}.jpg`, type: "jpeg", quality: 86 });
}
await browser.close();
console.log("public/images/og-ar.jpg, og-en.jpg");

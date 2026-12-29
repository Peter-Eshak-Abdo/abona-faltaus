// Core Web Vitals on a slow phone (first visit, no saved pages): 1.6 Mbit/s, 150 ms, CPU four times slower.
//   BASE_URL=http://localhost:3100 node scripts/perf-phone.mjs [/route ...]     fails when a page jumps (CLS above 0.1)
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome" });
const base = process.env.BASE_URL ?? "http://localhost:3100";
const routes = process.argv.slice(2);
let jumps = 0;
for (const r of routes.length ? routes : ["/", "/bible", "/liturgies", "/readings", "/tasbeha", "/agpeya", "/community", "/synaxarium"]) {
 const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: "ar-EG", serviceWorkers: "block" }); const p = await c.newPage(); const s = await c.newCDPSession(p);
 await s.send("Network.enable"); await s.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 }); await s.send("Emulation.setCPUThrottlingRate", { rate: 4 });
 let bytes = 0, js = 0; const types = new Map(); s.on("Network.responseReceived", (e) => types.set(e.requestId, e.type)); s.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; if (types.get(e.requestId) === "Script") js += e.encodedDataLength; });
 await p.addInitScript(() => { window.__v = { lcp: 0, cls: 0, tbt: 0 }; new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__v.lcp = e.startTime; window.__v.el = (e.element?.tagName ?? "") + " " + (e.element?.textContent ?? "").slice(0, 25); } }).observe({ type: "largest-contentful-paint", buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__v.cls += e.value; }).observe({ type: "layout-shift", buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.tbt += Math.max(0, e.duration - 50); }).observe({ type: "longtask", buffered: true }); });
 await p.goto(base + r, { waitUntil: "load", timeout: 60000 }); await p.waitForTimeout(4000);
 const v = await p.evaluate(() => ({ ...window.__v, fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime }));
 console.log(r.padEnd(12), `FCP ${(v.fcp/1000).toFixed(1)}s LCP ${(v.lcp/1000).toFixed(1)}s CLS ${v.cls.toFixed(3)} TBT ${Math.round(v.tbt)}ms  total ${Math.round(bytes/1024)}KB js ${Math.round(js/1024)}KB  | ${v.el}`); if (v.cls > 0.1) jumps++;
 await c.close(); }
await b.close();
process.exit(jumps ? 1 : 0);

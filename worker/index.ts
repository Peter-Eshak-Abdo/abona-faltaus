// worker/index.ts — custom service-worker code merged into the next-pwa (Workbox) worker.
//
// The project's tsconfig uses the DOM lib (the "webworker" lib conflicts with it), so the few
// service-worker APIs used here are declared locally.
import { buildNotification, clickTarget, parsePush, shouldShowPush } from "../lib/push/payload";

type ExtendableEvt = Event & { waitUntil(promise: Promise<unknown>): void };
type PushEvt = ExtendableEvt & { data: { json(): unknown; text(): string } | null };
type NotificationClickEvt = ExtendableEvt & { action: string; notification: Notification };
type MessageEvt = Event & { data: unknown };
type WindowClientLike = { url: string; focus?: () => Promise<unknown> };

interface ServiceWorkerScope {
  importScripts?: (...urls: string[]) => void;
  registration: ServiceWorkerRegistration;
  clients: {
    matchAll(options: { type: "window"; includeUncontrolled: boolean }): Promise<WindowClientLike[]>;
    openWindow?(url: string): Promise<unknown>;
    claim(): Promise<void>;
  };
  skipWaiting(): Promise<void>;
  addEventListener(type: "push", listener: (event: PushEvt) => void): void;
  addEventListener(type: "notificationclick", listener: (event: NotificationClickEvt) => void): void;
  addEventListener(type: "install", listener: (event: ExtendableEvt) => void): void;
  addEventListener(type: "activate", listener: (event: ExtendableEvt) => void): void;
  addEventListener(type: "message", listener: (event: MessageEvt) => void): void;
}

const ctx = self as unknown as ServiceWorkerScope;

// 1. OneSignal's service-worker SDK: it receives OneSignal pushes and shows them itself. OneSignal.init
// registers this file (/sw.js) as its worker (serviceWorkerPath), so there is one worker for the scope.
let oneSignalSdkLoaded = false;
try {
  if (typeof ctx.importScripts === "function") {
    ctx.importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
    oneSignalSdkLoaded = true;
  }
} catch (e) {
  console.warn("Could not import OneSignal worker in SW:", e);
}

// 2. Our push handler shows only what OneSignal's SDK does not (see lib/push/payload.ts): showing every
// push here as well made each OneSignal notification appear twice. A deterministic tag with
// renotify:false turns any repeated delivery into a silent replacement.
ctx.addEventListener("push", (event) => {
  const data = parsePush(event.data);
  if (!shouldShowPush(data, oneSignalSdkLoaded)) return;
  const { title, options } = buildNotification(data);
  event.waitUntil(ctx.registration.showNotification(title, options));
});

// 3. Open (or focus) the page for the notification or the pressed button.
ctx.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(clickTarget(event.notification.data, event.action), self.location.origin).href;
  event.waitUntil(
    ctx.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === target && client.focus) return client.focus();
      }
      return ctx.clients.openWindow?.(target);
    }),
  );
});

// 4. Install: activate at once, and keep the core pages ready for offline use. Without this, a page
// worked offline only if it had been opened online before (a Bible opened first offline was blank).
// Same cache as the navigation NetworkFirst rule in next.config.js, keyed by URL like a navigation.
// Failures are ignored: install must never fail because one page could not be fetched.
const CORE_PAGES = [
  "/",
  "/prayers",
  "/agpeya",
  "/bible",
  "/liturgies",
  "/tasbeha",
  "/readings",
  "/synaxarium",
  "/al7an",
  "/calendar",
  "/daily-verse",
  "/exam/individual-questions",
];
const PAGES_CACHE = "pages-cache";

async function precacheCorePages(): Promise<void> {
  const cache = await caches.open(PAGES_CACHE);
  await Promise.all(
    CORE_PAGES.map(async (path) => {
      try {
        // The request carries the visitor's language and NEXT_LOCALE cookie, so the server answers with (or
        // redirects to) the page in their locale: store it under that final URL (/x or /en/x), with the
        // `redirected` flag cleared — a redirected response can't answer a navigation.
        const res = await fetch(path, { credentials: "same-origin" });
        if (!res.ok || !res.headers.get("content-type")?.includes("text/html")) return;
        const key = res.url || path;
        if (await cache.match(key)) return; // a fresher copy from a real visit wins
        const clean = res.redirected
          ? new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers })
          : res;
        await cache.put(key, clean);
      } catch {
        // offline during install, or the page failed: it is cached on the next visit instead
      }
    }),
  );
}

// The Bible reader loads a small index and then one file per book. Keep the index and the books most
// opened first (Genesis, Psalms, Matthew, John) so /bible opened for the first time offline still
// reads; other books are cached as they are opened. Same caches and URLs as the runtime rules.
const BIBLE_INDEX = "/bible-json/chunks/ar/index.json";
const BIBLE_FIRST_BOOKS = ["gn", "ps", "mt", "jn"];

async function precacheBibleStart(): Promise<void> {
  try {
    const res = await fetch(BIBLE_INDEX);
    if (!res.ok) return;
    const index = (await res.clone().json()) as { books: { abbrev: string; file: number; v: string }[] };
    await (await caches.open("static-json-cache")).put(BIBLE_INDEX, res);
    const chunks = await caches.open("bible-chunks");
    await Promise.all(
      index.books
        .filter((b) => BIBLE_FIRST_BOOKS.includes(b.abbrev))
        .map(async (b) => {
          const url = `/bible-json/chunks/ar/${b.file}.json?v=${b.v}`;
          if (await chunks.match(url)) return;
          const chunk = await fetch(url);
          if (chunk.ok) await chunks.put(url, chunk);
        }),
    );
  } catch {
    // offline during install: the reader caches what it opens
  }
}

// Verse of the Day pool (same cache and URL as the runtime .json rule): today's verse opens offline.
const DAILY_VERSES = "/data/daily-verses.json";
async function precacheDailyVerses(): Promise<void> {
  try {
    const cache = await caches.open("static-json-cache");
    if (await cache.match(DAILY_VERSES)) return;
    const res = await fetch(DAILY_VERSES);
    if (res.ok) await cache.put(DAILY_VERSES, res);
  } catch {
    // offline during install
  }
}

ctx.addEventListener("install", (event) => {
  ctx.skipWaiting();
  event.waitUntil(Promise.all([precacheCorePages(), precacheBibleStart(), precacheDailyVerses()]));
});

// 5. استلام التحكم بجميع الصفحات فوراً
ctx.addEventListener("activate", (event) => {
  event.waitUntil(ctx.clients.claim());
});

// 6. استقبال أوامر الرسائل (مثل تخطي الانتظار)
ctx.addEventListener("message", (event) => {
  const msg = event.data as { type?: string } | null;
  if (msg && msg.type === "SKIP_WAITING") {
    ctx.skipWaiting();
  }
  // Sent by the app when it opens online (at most daily). iOS WebKit may evict a site's caches after
  // weeks without use while the worker stays installed, so install-time precaching alone is not enough
  // for a cold start in Airplane Mode. Each step skips what is still cached.
  if (msg && msg.type === "WARM_OFFLINE") {
    (event as MessageEvt & ExtendableEvt).waitUntil?.(Promise.all([precacheCorePages(), precacheBibleStart(), precacheDailyVerses()]));
  }
});

export {};

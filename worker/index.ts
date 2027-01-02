// worker/index.ts — custom service-worker code merged into the next-pwa (Workbox) worker.
//
// The project's tsconfig uses the DOM lib (the "webworker" lib conflicts with it), so the few
// service-worker APIs used here are declared locally.
import { flushOutbox, SYNC_TAG } from "../lib/offline/background-sync";
import { answerNavigation, isPageAddress, keepCorePages, keepOpened, preferredPrefix } from "../lib/offline/pages";
import { buildNotification, clickTarget, parsePush, shouldShowPush } from "../lib/push/payload";

type ExtendableEvt = Event & { waitUntil(promise: Promise<unknown>): void };
type PushEvt = ExtendableEvt & { data: { json(): unknown; text(): string } | null };
type NotificationClickEvt = ExtendableEvt & { action: string; notification: Notification };
type MessageEvt = Event & { data: unknown; waitUntil?(promise: Promise<unknown>): void };
type FetchEvt = ExtendableEvt & { request: Request; respondWith(response: Promise<Response>): void };
type SyncEvt = ExtendableEvt & { tag: string; lastChance: boolean };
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
  addEventListener(type: "fetch", listener: (event: FetchEvt) => void): void;
  addEventListener(type: "sync", listener: (event: SyncEvt) => void): void;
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

// 4. Pages. This listener is registered before Workbox's own (this file is imported at the top of sw.js), and it is
// the only one that answers navigations: next-pwa's built-in "start-url" rule kept its own, never filled, copy of "/",
// so the installed app opened on the offline page although the home page was saved.
ctx.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  if (!isPageAddress(new URL(request.url), self.location.origin)) return;
  event.stopImmediatePropagation();
  const tasks: Promise<unknown>[] = [];
  const answer = answerNavigation(request, { online: navigator.onLine !== false, keep: (task) => tasks.push(task) });
  event.respondWith(answer);
  event.waitUntil(answer.then(() => Promise.all(tasks), () => undefined));
});

// 5. Changes made without a connection (lib/offline/background-sync.ts). The browser wakes the worker when it is back
// online, also with the site closed. Rejecting tells it to wake us again later.
ctx.addEventListener("sync", (event) => {
  if (event.tag !== SYNC_TAG) return;
  event.waitUntil(
    flushOutbox({ force: true }).then(({ pending }) => {
      if (pending && !event.lastChance) throw new Error(`${pending} changes still waiting`);
    }),
  );
});

// The Bible reader loads a small index per language and then one file per book. Keep the indexes and the books most
// opened first (Genesis, Psalms, Matthew, John) in Arabic and in the reader's language, so /bible opened for the first
// time offline still reads; other books are cached as they are opened. Same caches and URLs as the runtime rules.
const BIBLE_FIRST_BOOKS = ["gn", "ps", "mt", "jn"];

async function precacheBibleStart(): Promise<void> {
  const own = (await preferredPrefix()).slice(1);
  await Promise.allSettled(
    ["ar", "en", "cop"].map(async (lang) => {
      const indexUrl = `/bible-json/chunks/${lang}/index.json`;
      const res = await fetch(indexUrl, { cache: "no-cache" });
      if (!res.ok) return;
      const index = (await res.clone().json()) as { books: { abbrev: string; file: number; v: string }[] };
      await (await caches.open("static-json-cache")).put(indexUrl, res);
      if (lang !== "ar" && lang !== own) return;
      const chunks = await caches.open("bible-chunks");
      await Promise.all(
        index.books
          .filter((b) => BIBLE_FIRST_BOOKS.includes(b.abbrev))
          .map(async (b) => {
            const url = `/bible-json/chunks/${lang}/${b.file}.json?v=${b.v}`;
            if (await chunks.match(url)) return;
            const chunk = await fetch(url);
            if (chunk.ok) await chunks.put(url, chunk);
          }),
      );
    }),
  );
}

// The verses and the sayings of the Fathers (same cache and URLs as the runtime .json rule): today's open offline.
const DAILY_WORDS = ["/data/daily-verses.json", "/data/fathers-quotes.json"];
async function precacheDailyWords(): Promise<void> {
  const cache = await caches.open("static-json-cache");
  await Promise.allSettled(
    DAILY_WORDS.map(async (file) => {
      // Always asked again (a small conditional request): an old copy has no English and Coptic texts.
      const res = await fetch(file, { cache: "no-cache" });
      if (res.ok) await cache.put(file, res);
    }),
  );
}

// The pages first: their answer says which language the reader uses.
const keepStart = (refresh: boolean) =>
  Promise.allSettled([
    keepCorePages({ refresh })
      .catch(() => undefined)
      .then(precacheBibleStart),
    precacheDailyWords().catch(() => undefined),
  ]);

// 6. Install: at once, with the main pages ready for a start without a connection. Failures are ignored: a page that
// could not be fetched now must not stop the new version.
ctx.addEventListener("install", (event) => {
  void ctx.skipWaiting();
  event.waitUntil(keepStart(true));
});
ctx.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all([ctx.clients.claim(), caches.delete("start-url")]));
});

// 7. Messages from the pages.
ctx.addEventListener("message", (event) => {
  const msg = event.data as { type?: string; address?: string } | null;
  if (msg?.type === "SKIP_WAITING") void ctx.skipWaiting();
  // Sent when the app opens online (at most daily, and after "clear saved content"): iOS may remove a site's caches after
  // weeks without use while the worker stays. What is still there is not fetched again.
  if (msg?.type === "WARM_OFFLINE") event.waitUntil?.(keepStart(false));
  // A page reached inside the app never went through a navigation: keep it too.
  if (msg?.type === "KEEP_PAGE" && typeof msg.address === "string") event.waitUntil?.(keepOpened(msg.address).catch(() => undefined));
});

export {};

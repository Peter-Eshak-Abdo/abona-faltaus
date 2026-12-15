// worker/index.ts — custom service-worker code merged into the next-pwa (Workbox) worker.
//
// The project's tsconfig uses the DOM lib (the "webworker" lib conflicts with it), so the few
// service-worker APIs used here are declared locally.

type ExtendableEvt = Event & { waitUntil(promise: Promise<unknown>): void };
type PushEvt = ExtendableEvt & { data: { json(): unknown; text(): string } | null };
type NotificationClickEvt = ExtendableEvt & { action: string; notification: Notification };
type MessageEvt = Event & { data: unknown };
type WindowClientLike = { url: string; focus?: () => Promise<unknown> };
type NotificationAction = { action: string; title: string; icon?: string };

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

/** OneSignal / custom push payload (all optional; providers differ). */
type PushButton = { id?: string; text?: string; icon?: string; url?: string };
type PushPayload = {
  title?: string;
  body?: string;
  alert?: string;
  url?: string;
  headings?: { ar?: string; en?: string };
  contents?: { ar?: string; en?: string };
  custom?: { u?: string };
  web_buttons?: PushButton[];
  actions?: PushButton[];
};
type NotificationData = { url?: string; actionUrls?: Record<string, string> };

const ctx = self as unknown as ServiceWorkerScope;

const ICON = "/images/icons/android-chrome-192x192.png";
const BADGE = "/images/icons/favicon-32x32.png";

// 1. استدعاء OneSignal SDK Worker لضمان استلام إشعارات OneSignal الموجهة
try {
  if (typeof ctx.importScripts === "function") {
    ctx.importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
  }
} catch (e) {
  console.warn("Could not import OneSignal worker in SW:", e);
}

// 2. معالج Push احتياطي لمنع ظهور رسالة Chrome: "This site has been updated in the background"
ctx.addEventListener("push", (event) => {
  if (!event.data) {
    event.waitUntil(
      ctx.registration.showNotification("أبونا فلتاؤس", {
        body: "بركة جديدة وتأمل روحي متاح لك اليوم في التطبيق.",
        icon: ICON,
        badge: BADGE,
      })
    );
    return;
  }

  try {
    const data = event.data.json() as PushPayload;
    const title =
      data.title ||
      data.headings?.ar ||
      data.headings?.en ||
      "أبونا فلتاؤس — آية اليوم";
    const body =
      data.body ||
      data.contents?.ar ||
      data.contents?.en ||
      data.alert ||
      "اضغط لقراءة آية وتأمل اليوم.";

    // دعم أزرار الإجراءات في إشعارات الويب (تفسير الآية، مشاركة الآية)
    const actions: NotificationAction[] = [];
    const actionUrls: Record<string, string> = {};

    const rawButtons = data.web_buttons || data.actions || [];
    if (Array.isArray(rawButtons)) {
      rawButtons.forEach((btn) => {
        if (btn.id && btn.text) {
          actions.push({
            action: btn.id,
            title: btn.text,
            icon: btn.icon,
          });
          if (btn.url) {
            actionUrls[btn.id] = btn.url;
          }
        }
      });
    }

    const notificationData: NotificationData = { url: data.custom?.u || data.url || "/", actionUrls };
    // `actions` is part of the service-worker NotificationOptions (not in the DOM lib's type).
    const options: NotificationOptions & { actions?: NotificationAction[] } = {
      body,
      icon: ICON,
      badge: BADGE,
      actions: actions.length > 0 ? actions : undefined,
      data: notificationData,
    };
    event.waitUntil(ctx.registration.showNotification(title, options));
  } catch {
    const text = event.data.text();
    event.waitUntil(
      ctx.registration.showNotification("أبونا فلتاؤس", {
        body: text || "تأمل وآية اليوم جاهزة لك.",
        icon: ICON,
        badge: BADGE,
      })
    );
  }
});

// 3. فتح الرابط عند النقر على الإشعار أو أزرار الإجراءات
ctx.addEventListener("notificationclick", (event) => {
  event.notification.close();

  let urlToOpen = "/";
  const notificationData: unknown = event.notification.data;

  if (typeof notificationData === "string") {
    urlToOpen = notificationData;
  } else if (notificationData && typeof notificationData === "object") {
    const nd = notificationData as NotificationData;
    urlToOpen = nd.url || "/";
    // إذا كان النقر على زر مخصص (مثل: interpret-verse أو share-verse)
    if (event.action && nd.actionUrls?.[event.action]) {
      urlToOpen = nd.actionUrls[event.action];
    }
  }

  event.waitUntil(
    ctx.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === urlToOpen && client.focus) {
          return client.focus();
        }
      }
      if (ctx.clients.openWindow) {
        return ctx.clients.openWindow(urlToOpen);
      }
    })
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
});

export {};

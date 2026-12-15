// What the service worker does with one push message (pure, shared by worker/index.ts and tests).
//
// The worker imports OneSignal's service-worker SDK, which shows every OneSignal push itself. Our own
// `push` listener used to show every push too, so each OneSignal notification appeared twice. Now the
// listener only handles what OneSignal's SDK will not: non-OneSignal payloads, or OneSignal payloads
// when the SDK could not be loaded. Every notification also carries a deterministic `tag` with
// `renotify: false`, so a message delivered twice (two schedulers, a retried send, two subscriptions on
// one device) replaces the first one silently instead of stacking.

export type PushButton = { id?: string; text?: string; icon?: string; url?: string; n?: string; i?: string };
export type PushPayload = {
  title?: string;
  body?: string;
  alert?: string;
  url?: string;
  tag?: string;
  icon?: string;
  headings?: { ar?: string; en?: string };
  contents?: { ar?: string; en?: string };
  /** OneSignal: i = notification id, u = launch URL, a = additional data. */
  custom?: { i?: string; u?: string; a?: Record<string, unknown> };
  web_buttons?: PushButton[];
  actions?: PushButton[];
  /** OneSignal's action buttons. */
  o?: PushButton[];
};

export type NotificationAction = { action: string; title: string; icon?: string };
export type NotificationData = { url: string; actionUrls: Record<string, string> };

export const PUSH_ICON = "/images/icons/android-chrome-192x192.png";
export const PUSH_BADGE = "/images/icons/favicon-32x32.png";
const APP_NAME = "أبونا فلتاؤس";

export function parsePush(raw: { json(): unknown; text(): string } | null): PushPayload | null {
  if (!raw) return null;
  try {
    const data = raw.json();
    return data && typeof data === "object" ? (data as PushPayload) : null;
  } catch {
    const text = raw.text?.().trim();
    return text ? { body: text } : null;
  }
}

export function isOneSignalPayload(data: PushPayload | null): boolean {
  return !!data && typeof data.custom === "object" && typeof data.custom?.i === "string" && data.custom.i.length > 0;
}

/** Shown by our listener? (OneSignal's SDK shows its own payloads when it is loaded.) */
export function shouldShowPush(data: PushPayload | null, oneSignalSdkLoaded: boolean): boolean {
  return !(oneSignalSdkLoaded && isOneSignalPayload(data));
}

function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function sameOriginPath(url: string | undefined): string {
  if (!url) return "/";
  try {
    const u = new URL(url, "https://app.invalid");
    // Only paths on this site: an absolute URL to our own deployment is reduced to its path.
    return u.host === "app.invalid" || /(^|\.)abona-faltaus\.vercel\.app$/.test(u.host) ? `${u.pathname}${u.search}${u.hash}` || "/" : "/";
  } catch {
    return "/";
  }
}

export function buildNotification(data: PushPayload | null): {
  title: string;
  options: NotificationOptions & { actions?: NotificationAction[]; renotify?: boolean };
} {
  const d = data ?? {};
  const title = d.title || d.headings?.ar || d.headings?.en || APP_NAME;
  const body = d.body || d.contents?.ar || d.contents?.en || d.alert || "بركة جديدة وتأمل روحي متاح لك اليوم في التطبيق.";
  const actions: NotificationAction[] = [];
  const actionUrls: Record<string, string> = {};
  for (const b of [...(d.web_buttons ?? []), ...(d.actions ?? []), ...(d.o ?? [])]) {
    const id = b.id ?? b.i;
    const text = b.text ?? b.n;
    if (!id || !text) continue;
    actions.push({ action: id, title: text, icon: b.icon });
    if (b.url) actionUrls[id] = sameOriginPath(b.url);
  }
  const tag = d.tag || (d.custom?.i ? `os-${d.custom.i}` : `af-${hash(`${title}\n${body}`)}`);
  return {
    title,
    options: {
      body,
      icon: PUSH_ICON,
      badge: PUSH_BADGE,
      tag,
      renotify: false,
      actions: actions.length ? actions.slice(0, 2) : undefined,
      data: { url: sameOriginPath(d.custom?.u || d.url), actionUrls } satisfies NotificationData,
    },
  };
}

/** Where a click on the notification (or one of its buttons) should go. */
export function clickTarget(data: unknown, action: string): string {
  if (typeof data === "string") return sameOriginPath(data);
  if (data && typeof data === "object") {
    const nd = data as Partial<NotificationData>;
    if (action && nd.actionUrls?.[action]) return sameOriginPath(nd.actionUrls[action]);
    return sameOriginPath(nd.url);
  }
  return "/";
}

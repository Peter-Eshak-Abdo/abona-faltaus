// lib/offline/pages.ts — the site's pages kept on the device, so that a cold start without a connection opens them.
// Used by the service worker (install, navigation) and by Settings → "save for offline" (no React here).
//
// Each page is stored under its own address in its own language (/bible, /en/bible), together with the scripts, styles
// and fonts its HTML names: HTML whose scripts are missing is a blank page. Other spellings of an address (/ar/bible,
// /bible/, /bible?utm_source=x, or /bible for someone who reads in English) are led to it by `findPage`.

export const PAGES_CACHE = "pages-cache";
export const STATIC_CACHE = "next-static-cache";
const META_CACHE = "offline-meta";
const PREFIX_KEY = "/__offline/prefix";
const OFFLINE_PAGE = "/~offline";

export const CORE_PAGES = [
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
  "/studio",
  "/customize",
  "/settings",
  "/review",
  "/community",
  "/preparation",
  "/servants/library",
  "/class-coordinator",
  "/community/guidelines",
  "/exam/individual-questions",
  "/exam/individual-questions/exam-individual",
] as const;
/** Names people use for a section; next.config.js redirects the same ones online. */
export const PAGE_ALIASES: Record<string, string> = { "/mass": "/liturgies", "/katamaros": "/readings", "/hymns": "/al7an" };

export const PREFIXES = ["", "/en", "/cop"] as const;
export type Prefix = (typeof PREFIXES)[number];
const MAX_PAGES = 120;
const TRACKING = /^(?:utm_\w+|fbclid|gclid|source|ref|_rsc)$/;
/** Accounts and administration always come from the server. */
const NEVER_KEPT = /^\/(?:admin|auth)(?:\/|$)/;

export const prefixOf = (path: string): Prefix => (PREFIXES.find((p) => p && (path === p || path.startsWith(`${p}/`))) ?? "") as Prefix;

/** "/ar/bible/?utm_source=x#v3" → { prefix: "", path: "/bible", query: "" }. */
export function normalize(url: URL): { prefix: Prefix; path: string; query: string } {
  let path = url.pathname.replace(/\/{2,}/g, "/").replace(/(.)\/$/, "$1");
  if (path === "/ar" || path.startsWith("/ar/")) path = path.slice(3) || "/";
  const prefix = prefixOf(path);
  path = path.slice(prefix.length) || "/";
  const query = new URLSearchParams([...url.searchParams].filter(([k]) => !TRACKING.test(k)));
  return { prefix, path: PAGE_ALIASES[path] ?? path, query: query.size ? `?${query}` : "" };
}

export const addressOf = (prefix: Prefix, path: string, query = ""): string => `${path === "/" ? prefix || "/" : prefix + path}${query}`;

/** The addresses that may answer `url`, best first. `preferred`: the language this device reads the site in. */
export function candidates(url: URL, preferred: Prefix): string[] {
  const { prefix, path, query } = normalize(url);
  // An address without a language means Arabic, or the reader's own language (the server redirects the same way).
  const prefixes = prefix ? [prefix] : [...new Set<Prefix>([preferred, "", ...PREFIXES])];
  return [...new Set(prefixes.flatMap((p) => [addressOf(p, path, query), addressOf(p, path)]))];
}

/** The scripts, styles and fonts a page's HTML names, also inside its React data ("static/chunks/…"). */
export function assetsOf(html: string): string[] {
  const found = new Set<string>();
  for (const [, file] of html.matchAll(/(?:\/_next\/|["'\\])(static\/(?:chunks|css|media)\/[^"'\\\s<>?]+?\.(?:js|css|woff2?|ttf))/g)) found.add(`/_next/${file}`);
  return [...found];
}

const decoded = (path: string) => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

/** Every build file on the device, whichever cache holds it (Workbox's precache or the runtime one). */
export async function keptAssets(): Promise<Set<string>> {
  const kept = new Set<string>();
  for (const name of await caches.keys()) {
    if (name !== STATIC_CACHE && !name.includes("precache")) continue;
    for (const request of await (await caches.open(name)).keys()) {
      const path = new URL(request.url).pathname;
      if (path.startsWith("/_next/static/")) kept.add(decoded(path));
    }
  }
  return kept;
}

const isHtml = (res: Response) => res.ok && !!res.headers.get("content-type")?.includes("text/html");
const matching = { ignoreVary: true } as const;

/** A copy that can answer a navigation: without the "redirected" mark, and with the body's real length and encoding. */
export async function cleanCopy(res: Response): Promise<Response> {
  const headers = new Headers(res.headers);
  for (const name of ["content-encoding", "content-length", "set-cookie"]) headers.delete(name);
  return new Response(await res.blob(), { status: res.status, headers });
}

export async function preferredPrefix(): Promise<Prefix> {
  const saved = await (await (await caches.open(META_CACHE)).match(PREFIX_KEY))?.text();
  return PREFIXES.find((p) => p === saved) ?? "";
}
async function prefer(prefix: Prefix): Promise<void> {
  await (await caches.open(META_CACHE)).put(PREFIX_KEY, new Response(prefix));
}

/** Keeps a page the visitor opened. Returns its HTML, or null when it is not a page to keep. */
export async function keepPage(address: string, res: Response): Promise<string | null> {
  const url = new URL(res.url || address, self.location.origin);
  const { prefix, path, query } = normalize(url);
  if (!isHtml(res) || NEVER_KEPT.test(path)) return null;
  const copy = await cleanCopy(res);
  const html = await copy.clone().text();
  const cache = await caches.open(PAGES_CACHE);
  await cache.put(addressOf(prefix, path, query), copy);
  if (path !== OFFLINE_PAGE) await prefer(prefix);
  const keys = await cache.keys();
  if (keys.length > MAX_PAGES) {
    const core = new Set<string>(CORE_PAGES);
    const oldest = keys.find((k) => !core.has(normalize(new URL(k.url)).path));
    if (oldest) await cache.delete(oldest);
  }
  return html;
}

export interface SavedPage {
  address: string;
  /** Build files fetched for it, and their size. */
  files: number;
  bytes: number;
}

/**
 * Fetches a page and every build file it names that is not on the device yet. Throws when one cannot be had.
 * `htmlOnly`: during an install, when Workbox is fetching all the build files of the same version itself.
 */
export async function savePage(address: string, kept?: Set<string>, { htmlOnly = false } = {}): Promise<SavedPage> {
  const have = kept ?? (htmlOnly ? new Set<string>() : await keptAssets());
  const res = await fetch(address, { credentials: "same-origin", cache: "no-cache" });
  if (!isHtml(res)) throw new Error(`HTTP ${res.status}`);
  const html = (await keepPage(address, res)) ?? "";
  const missing = htmlOnly ? [] : assetsOf(html).filter((a) => !have.has(decoded(a)));
  const cache = await caches.open(STATIC_CACHE);
  const sizes = await Promise.all(
    missing.map(async (asset) => {
      have.add(decoded(asset));
      const file = await fetch(asset);
      if (!file.ok) {
        have.delete(decoded(asset));
        throw new Error(`HTTP ${file.status}`);
      }
      const copy = await cleanCopy(file);
      const { size } = await copy.clone().blob();
      await cache.put(asset, copy);
      return size;
    }),
  );
  return { address, files: missing.length, bytes: sizes.reduce((a, b) => a + b, new Blob([html]).size) };
}

/** Whether a page opens without a connection: it is stored, not empty, and so is every build file it names. */
export async function pageReady(address: string, kept?: Set<string>): Promise<boolean> {
  const html = await (await (await caches.open(PAGES_CACHE)).match(address, matching))?.text();
  if (!html || html.length < 500) return false;
  const have = kept ?? (await keptAssets());
  return assetsOf(html).every((a) => have.has(decoded(a)));
}

export const corePagesIn = (prefix: Prefix): string[] => [...CORE_PAGES, OFFLINE_PAGE].map((p) => addressOf(prefix, p));

/**
 * The main pages in the reader's language. `refresh` (a new version is being installed) replaces all the stored ones,
 * because the old HTML names scripts that leave with the old version; otherwise only what is missing is fetched.
 * One page that fails does not stop the others.
 */
export async function keepCorePages({ refresh = false }: { refresh?: boolean } = {}): Promise<void> {
  const kept = await keptAssets();
  let prefix = await preferredPrefix();
  try {
    // The answer to "/" says which language the server chose for this visitor.
    const home = await fetch("/", { credentials: "same-origin" });
    if (isHtml(home)) prefix = normalize(new URL(home.url || "/", self.location.origin)).prefix;
  } catch {
    if (refresh) return; // no connection: nothing can be replaced now
  }
  const cache = await caches.open(PAGES_CACHE);
  const stored = refresh ? (await cache.keys()).map((k) => new URL(k.url)).map((u) => u.pathname + u.search) : [];
  const queue = [...new Set([...corePagesIn(prefix), ...stored])];
  const next = async () => {
    for (let address = queue.shift(); address !== undefined; address = queue.shift()) {
      try {
        if (!refresh && (await pageReady(address, kept))) continue;
        await savePage(address, kept, { htmlOnly: refresh });
      } catch {
        // The old copy names scripts that leave with the old version: a blank page. The offline page at least explains,
        // and WARM_OFFLINE (the next time the app is open) fetches what is missing.
        if (refresh) await cache.delete(address);
      }
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  await prefer(prefix); // visited pages in another language were refreshed as well
}

/** The stored page for an address; `address` differs from the one asked when the browser has to be sent there. */
export async function findPage(url: URL): Promise<{ address: string; response: Response } | null> {
  const cache = await caches.open(PAGES_CACHE);
  for (const address of candidates(url, await preferredPrefix())) {
    const response = await cache.match(address, matching);
    if (response) return { address, response };
  }
  return null;
}

/** What a navigation gets without a connection: the stored page (or a redirect to it), or null. */
export async function answerOffline(url: URL): Promise<Response | null> {
  const found = await findPage(url);
  if (!found) return null;
  // Another path (language, alias, trailing slash): the address bar and the app's router must agree with the page.
  const target = new URL(found.address, url.origin);
  if (target.pathname === url.pathname) return cleanCopy(found.response);
  if (!target.search) target.search = url.search;
  return Response.redirect(target.href, 302);
}

export async function offlineNotice(): Promise<Response | null> {
  const cache = await caches.open(PAGES_CACHE);
  const own = await cache.match(addressOf(await preferredPrefix(), OFFLINE_PAGE), matching);
  const any = own ?? (await caches.match(OFFLINE_PAGE, { ignoreSearch: true, ignoreVary: true }));
  return any ? cleanCopy(any) : null;
}

/** A page reached inside the app, without a navigation the worker could see: remembered, and kept if it is not yet. */
export async function keepOpened(address: string): Promise<void> {
  const url = new URL(address, self.location.origin);
  const { prefix, path } = normalize(url);
  if (!isPageAddress(url, self.location.origin) || NEVER_KEPT.test(path)) return;
  await prefer(prefix);
  const page = addressOf(prefix, path);
  if (!(await pageReady(page))) await savePage(page);
}

/** Page addresses the worker answers: not the API, not files, not the sign-in callback. */
export const isPageAddress = (url: URL, origin: string): boolean => url.origin === origin && !/^\/(?:api|_next|_vercel|auth\/callback)(?:\/|$)/.test(url.pathname) && !/\.[a-z0-9]{2,12}$/i.test(url.pathname);

const PATIENCE_MS = 3_000;

/**
 * A navigation: the live page when it comes in time, the stored one when the network is slow, broken or absent.
 * `keep` receives work to finish after the answer (event.waitUntil).
 */
export async function answerNavigation(request: Request, { online = true, patience = PATIENCE_MS, keep = () => undefined }: { online?: boolean; patience?: number; keep?: (p: Promise<unknown>) => void } = {}): Promise<Response> {
  const url = new URL(request.url);
  const live = fetch(request).then((res) => {
    if (res.type !== "opaqueredirect" && isHtml(res)) keep(keepPage(url.href, res.clone()).catch(() => null));
    return res;
  });
  live.catch(() => undefined);
  if (!online) {
    const stored = await answerOffline(url);
    if (stored) return stored;
  } else {
    const late = new Promise<"late">((resolve) => setTimeout(() => resolve("late"), patience));
    const first = await Promise.race([live.catch(() => "failed" as const), late]);
    if (typeof first !== "string" && first.status < 500) return first;
    const stored = await answerOffline(url);
    if (stored) return stored;
    if (typeof first !== "string") return first; // the server's own error page
  }
  try {
    return await live;
  } catch {
    return (await offlineNotice()) ?? Response.error();
  }
}

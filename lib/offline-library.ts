"use client";

// What is kept on this device for use without a connection, per section, and how to fetch the rest. The service
// worker fills the same Cache Storage buckets as sections are opened (names: next.config.js), so a section the
// visitor has already read counts as saved without pressing anything.
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { bookFiles } from "@/components/liturgy-reader/offline";
import { loadCatalog, readingsUrl } from "@/components/liturgy-reader/data";
import { AUDIO_CACHE } from "@/lib/audio-cache";
import { getLiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { egyptToday } from "@/lib/egypt-date";
import { composeMassBook, composeTasbehaBook } from "@/lib/liturgies/books";
import { cleanCopy, corePagesIn, keptAssets, pageReady, PREFIXES, savePage } from "@/lib/offline/pages";
import { dataBucket, todayFiles } from "@/lib/offline/today";

export const OFFLINE_SECTIONS = ["app", "bible", "agpeya", "liturgies", "tasbeha", "hymns"] as const;
export type OfflineSection = (typeof OFFLINE_SECTIONS)[number];
export interface OfflineStatus {
  saved: number;
  /** null: no fixed total (each hymn is saved from its own page). */
  total: number | null;
}

const PATH: Record<OfflineSection, string> = { app: "/", bible: "/bible", agpeya: "/agpeya", liturgies: "/liturgies", tasbeha: "/tasbeha", hymns: "/al7an" };

export const offlineSupported = () => typeof window !== "undefined" && "caches" in window;

async function bibleFiles(): Promise<string[]> {
  const lists = await Promise.all(
    (["ar", "en", "cop"] as const).map(async (lang) => {
      const index = `/bible-json/chunks/${lang}/index.json`;
      const res = await fetchWithTimeout(index);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { books } = (await res.json()) as { books: { file: number; v: string }[] };
      return [index, ...books.map((b) => `/bible-json/chunks/${lang}/${b.file}.json?v=${b.v}`)];
    }),
  );
  return lists.flat();
}

/** The files of a section, its page first. `prefix` is the language part of the address ("" or "/en"). */
async function filesOf(section: OfflineSection, prefix: string): Promise<string[]> {
  if (section === "app") return [...corePagesIn(PREFIXES.find((p) => p === prefix) ?? ""), ...todayFiles()];
  const page = `${prefix}${PATH[section]}`;
  if (section === "bible") return [page, ...(await bibleFiles())];
  if (section === "liturgies" || section === "tasbeha") {
    const day = getLiturgicalDay(egyptToday());
    const catalog = await loadCatalog();
    const book = section === "liturgies" ? composeMassBook(day, catalog) : composeTasbehaBook(day, catalog);
    const files = await bookFiles([book], day, catalog);
    return [page, ...files.filter((f) => section === "liturgies" || f !== readingsUrl(day))];
  }
  return [page];
}

/** A page counts only with every script and style it names; any other file only with a body. */
async function savedBytes(url: string, kept: Set<string>): Promise<number | null> {
  const bucket = dataBucket(url);
  if (!bucket) return (await pageReady(url, kept)) ? 1 : null;
  const { size } = (await (await (await caches.open(bucket)).match(url, { ignoreVary: true }))?.blob()) ?? { size: 0 };
  return size || null;
}

export async function offlineStatus(section: OfflineSection, prefix: string): Promise<OfflineStatus> {
  if (section === "hymns") return { saved: (await (await caches.open(AUDIO_CACHE)).keys()).length, total: null };
  const [files, kept] = await Promise.all([filesOf(section, prefix), keptAssets()]);
  const saved = await Promise.all(files.map((f) => savedBytes(f, kept)));
  return { saved: saved.filter((n) => n !== null).length, total: files.length };
}

export interface DownloadProgress {
  section: OfflineSection;
  /** Files of this section that are on the device, of how many. */
  saved: number;
  total: number;
  /** The same over everything that was asked for, and the bytes that came over the network. */
  done: number;
  all: number;
  bytes: number;
}

/** Fetches one file into its cache; a page brings its scripts and styles. Returns its size. */
async function fetchFile(url: string, kept: Set<string>): Promise<number> {
  const bucket = dataBucket(url);
  if (!bucket) return (await savePage(url, kept)).bytes;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const copy = await cleanCopy(res);
  const { size } = await copy.clone().blob();
  if (!size) throw new Error("empty");
  await (await caches.open(bucket)).put(url, copy);
  return size;
}

/**
 * Fetches what is missing, a few files at a time. A file that fails is tried once more and does not stop the others;
 * the returned `missing` is what a second look at the caches did not find, so "ready" is never claimed for nothing.
 */
export async function downloadSections(sections: readonly OfflineSection[], prefix: string, onProgress: (p: DownloadProgress) => void): Promise<{ files: number; missing: string[]; bytes: number }> {
  const lists = await Promise.all(sections.filter((s) => s !== "hymns").map(async (section) => ({ section, files: await filesOf(section, prefix) })));
  const kept = await keptAssets();
  const all = lists.reduce((n, l) => n + l.files.length, 0);
  const saved = new Map<OfflineSection, number>();
  const queue = lists.flatMap(({ section, files }) => files.map((url) => ({ section, url, total: files.length, tries: 0 })));
  let done = 0;
  let bytes = 0;
  const worker = async () => {
    for (let job = queue.shift(); job !== undefined; job = queue.shift()) {
      const { section, url, total } = job;
      try {
        if ((await savedBytes(url, kept)) === null) {
          const size = await fetchFile(url, kept);
          bytes += size; // after the await: the other workers add to it as well
        }
      } catch {
        if (!navigator.onLine) return; // the rest would fail as well
        if (job.tries++ < 1) queue.push(job);
        continue;
      }
      saved.set(section, (saved.get(section) ?? 0) + 1);
      onProgress({ section, saved: saved.get(section) ?? 0, total, done: ++done, all, bytes });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  const files = [...new Set(lists.flatMap((l) => l.files))];
  const now = await keptAssets();
  const found = await Promise.all(files.map((f) => savedBytes(f, now)));
  return { files: files.length, missing: files.filter((_, i) => found[i] === null), bytes };
}

/**
 * Deletes the saved copies and asks for the latest version. The app's own files (Workbox's precache) stay: they are only
 * installed with a new version, so without them not even the offline page would open. Preferences stay.
 */
export async function clearOffline(): Promise<void> {
  await Promise.all((await caches.keys()).filter((name) => !name.includes("precache")).map((name) => caches.delete(name)));
  const registration = await navigator.serviceWorker?.getRegistration();
  registration?.active?.postMessage({ type: "WARM_OFFLINE" });
  await registration?.update().catch(() => undefined);
}

"use client";

// What is kept on this device for use without a connection, per section, and how to fetch the rest. The service
// worker fills the same Cache Storage buckets as sections are opened (names: next.config.js), so a section the
// visitor has already read counts as saved without pressing anything.
import { bookFiles } from "@/components/liturgy-reader/offline";
import { loadCatalog, readingsUrl } from "@/components/liturgy-reader/data";
import { AUDIO_CACHE } from "@/lib/audio-cache";
import { getLiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { egyptToday } from "@/lib/egypt-date";
import { composeMassBook, composeTasbehaBook } from "@/lib/liturgies/books";

export const OFFLINE_SECTIONS = ["bible", "agpeya", "liturgies", "tasbeha", "hymns"] as const;
export type OfflineSection = (typeof OFFLINE_SECTIONS)[number];
export interface OfflineStatus {
  saved: number;
  /** null: no fixed total (each hymn is saved from its own page). */
  total: number | null;
}

const PAGES = "pages-cache";
const PATH: Record<OfflineSection, string> = { bible: "/bible", agpeya: "/agpeya", liturgies: "/liturgies", tasbeha: "/tasbeha", hymns: "/al7an" };

export const offlineSupported = () => typeof window !== "undefined" && "caches" in window;

export function bucketFor(url: string): string {
  if (url.includes("/bible-json/chunks/")) return url.includes("?v=") ? "bible-chunks" : "static-json-cache";
  if (url.includes("/liturgy-data/")) return "liturgy-data";
  if (url.startsWith("/api/readings")) return "orthodox-data-cache";
  return PAGES;
}

async function bibleFiles(): Promise<string[]> {
  const lists = await Promise.all(
    (["ar", "en", "cop"] as const).map(async (lang) => {
      const index = `/bible-json/chunks/${lang}/index.json`;
      const res = await fetch(index);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { books } = (await res.json()) as { books: { file: number; v: string }[] };
      return [index, ...books.map((b) => `/bible-json/chunks/${lang}/${b.file}.json?v=${b.v}`)];
    }),
  );
  return lists.flat();
}

/** The files of a section, its page first. `prefix` is the language part of the address ("" or "/en"). */
async function filesOf(section: OfflineSection, prefix: string): Promise<string[]> {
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

const isSaved = async (url: string) => !!(await (await caches.open(bucketFor(url))).match(url));

export async function offlineStatus(section: OfflineSection, prefix: string): Promise<OfflineStatus> {
  if (section === "hymns") return { saved: (await (await caches.open(AUDIO_CACHE)).keys()).length, total: null };
  const files = await filesOf(section, prefix);
  const saved = await Promise.all(files.map(isSaved));
  return { saved: saved.filter(Boolean).length, total: files.length };
}

/** Fetches what is missing, a few files at a time. Throws when one cannot be fetched; what arrived is kept. */
export async function downloadSection(section: OfflineSection, prefix: string, onProgress: (s: OfflineStatus) => void): Promise<void> {
  const files = await filesOf(section, prefix);
  let saved = 0;
  const queue = [...files];
  const worker = async () => {
    for (let url = queue.shift(); url !== undefined; url = queue.shift()) {
      if (!(await isSaved(url))) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        // A redirected answer cannot be used for a navigation offline: store a clean copy.
        const copy = res.redirected ? new Response(await res.blob(), { status: res.status, headers: res.headers }) : res;
        await (await caches.open(bucketFor(url))).put(url, copy);
      }
      onProgress({ saved: ++saved, total: files.length });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

/** Deletes the saved copies (and any new version of the app is fetched on the next load). Preferences stay. */
export async function clearOffline(): Promise<void> {
  await Promise.all((await caches.keys()).map((name) => caches.delete(name)));
  const registration = await navigator.serviceWorker?.getRegistration();
  await registration?.update().catch(() => undefined);
}

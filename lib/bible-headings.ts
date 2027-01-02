// The titles of the sections inside the chapters, as printed Bibles have them. Written by scripts/bible/import-headings.mjs
// (which names the sources and their licences) and kept with the app, so they are there without a connection.
import { fetchWithTimeout } from "./fetch-timeout";

export type HeadingLang = "ar" | "en";
/** book → "chapter:verse" → title; chapters and verses count from 1. */
export type Headings = Record<string, Record<string, string>>;

const loading = new Map<HeadingLang, Promise<Headings>>();

export function loadHeadings(lang: HeadingLang): Promise<Headings> {
  let p = loading.get(lang);
  if (!p) {
    p = fetchWithTimeout(`/data/bible-headings/${lang}.json`).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<Headings>;
    });
    p.catch(() => loading.delete(lang));
    loading.set(lang, p);
  }
  return p;
}

/** The titles of one chapter by verse. `chapter` counts from 0, like the reader's. */
export function chapterHeadings(all: Headings | null, book: string, chapter: number): Map<number, string> {
  const prefix = `${chapter + 1}:`;
  return new Map(Object.entries(all?.[book] ?? {}).flatMap(([at, title]) => (at.startsWith(prefix) ? [[Number(at.slice(prefix.length)), title] as const] : [])));
}

export interface HeadingHit {
  book: string;
  chapter: number;
  verse: number;
  title: string;
}

export function searchHeadings(all: Headings, matches: (title: string) => boolean, keep: (book: string) => boolean = () => true): HeadingHit[] {
  const hits: HeadingHit[] = [];
  for (const [book, titles] of Object.entries(all)) {
    if (!keep(book)) continue;
    for (const [at, title] of Object.entries(titles)) {
      if (!matches(title)) continue;
      const [c, v] = at.split(":").map(Number);
      hits.push({ book, chapter: c - 1, verse: v, title });
    }
  }
  return hits;
}

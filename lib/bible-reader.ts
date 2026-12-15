// lib/bible-reader.ts — what the Bible page needs to know about books, chapters and verse ranges.
import { bookNames, oldTestament } from "@/lib/books";
import { COPTIC_BOOK_NAMES, loadBible, loadBibleSkeleton, type BookObj } from "@/lib/bible-utils";

export type BibleScript = "ar" | "cop" | "both";
export const BIBLE_SCRIPTS: readonly BibleScript[] = ["ar", "cop", "both"];
export const BIBLE_SCRIPT_KEY = "bible_reader_lang";
export const parseScript = (raw: string): BibleScript => (BIBLE_SCRIPTS.includes(raw as BibleScript) ? (raw as BibleScript) : "ar");

export type BibleLayout = "verses" | "paragraph";
export const BIBLE_LAYOUT_KEY = "bible_layout";
export const parseLayout = (raw: string): BibleLayout => (raw === "verses" ? "verses" : "paragraph");

export interface ReaderBook {
  abbrev: string;
  /** Arabic name. */
  name: string;
  /** Number of chapters in each text; 0 when the book is missing from it. */
  ar: number;
  cop: number;
}

const COPTIC_TO_ARABIC = new Map(Object.values(COPTIC_BOOK_NAMES).map((b) => [b.abbrev, b.arabic]));
const OLD = new Set<string>(oldTestament);

export const isOldTestament = (abbrev: string): boolean => OLD.has(abbrev);
export const chapterCount = (b: ReaderBook): number => b.ar || b.cop;

/**
 * The books of the reader. The Arabic list comes first and keeps its order, because favourites and the last place
 * read are stored as positions in it; the books that exist only in Coptic are added after it.
 */
export function mergeBooks(ar: readonly BookObj[], cop: readonly BookObj[]): ReaderBook[] {
  const coptic = new Map(cop.map((b) => [b.abbrev, b.chapters.length]));
  const known = new Set(ar.map((b) => b.abbrev));
  return [
    ...ar.map((b) => ({ abbrev: b.abbrev, name: b.name, ar: b.chapters.length, cop: coptic.get(b.abbrev) ?? 0 })),
    ...cop
      .filter((b) => !known.has(b.abbrev))
      .map((b) => ({
        abbrev: b.abbrev,
        name: bookNames[b.abbrev as keyof typeof bookNames] ?? COPTIC_TO_ARABIC.get(b.abbrev) ?? b.name,
        ar: 0,
        cop: b.chapters.length,
      })),
  ];
}

export async function loadReaderBooks(): Promise<ReaderBook[]> {
  const [ar, cop] = await Promise.all([
    loadBibleSkeleton("ar").catch(() => loadBible()), // falls back to Supabase
    loadBibleSkeleton("cop").catch(() => [] as BookObj[]), // Arabic alone is still a Bible
  ]);
  return mergeBooks(ar, cop);
}

export interface Place {
  book: number;
  chapter: number;
}

/** The next or previous chapter, across books; null at either end. */
export function stepChapter(books: readonly ReaderBook[], at: Place, step: 1 | -1): Place | null {
  const here = books[at.book];
  if (!here) return null;
  const chapter = at.chapter + step;
  if (chapter >= 0 && chapter < chapterCount(here)) return { book: at.book, chapter };
  const other = books[at.book + step];
  if (!other) return null;
  return { book: at.book + step, chapter: step === 1 ? 0 : chapterCount(other) - 1 };
}

/** A stored place may point outside the list (another version of the data): always return a valid one. */
export function safePlace(books: readonly ReaderBook[], raw: string | null): Place {
  try {
    const { bIdx, cIdx } = JSON.parse(raw ?? "") as { bIdx?: unknown; cIdx?: unknown };
    if (Number.isInteger(bIdx) && Number.isInteger(cIdx)) {
      const b = books[bIdx as number];
      if (b && (cIdx as number) >= 0 && (cIdx as number) < chapterCount(b)) return { book: bIdx as number, chapter: cIdx as number };
    }
  } catch {
    // nothing stored, or not readable
  }
  return { book: 0, chapter: 0 };
}

/** 1, 2, 3, 5 → "1-3، 5". */
export function verseRanges(verses: readonly number[]): string {
  const sorted = [...new Set(verses)].sort((a, b) => a - b);
  const runs: Array<[number, number]> = [];
  for (const v of sorted) {
    const last = runs[runs.length - 1];
    if (last && v === last[1] + 1) last[1] = v;
    else runs.push([v, v]);
  }
  return runs.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join("، ");
}

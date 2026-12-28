// lib/bible-reader.ts — what the Bible page needs to know about books, chapters and verse ranges.
import { bookNames, oldTestament } from "@/lib/books";
import { COPTIC_BOOK_NAMES } from "@/lib/bible-books-cop";
import { loadBible, loadBibleSkeleton, type BibleLang, type BookObj } from "@/lib/bible-utils";

/** The texts on the page, in the order they are shown. One alone, or several side by side. */
export const BIBLE_TEXTS = ["ar", "en", "cop"] as const satisfies readonly BibleLang[];
export const BIBLE_TEXTS_KEY = "bible_reader_lang";
const DEFAULT_TEXTS: Record<string, readonly BibleLang[]> = { ar: ["ar"], en: ["en"], cop: ["ar", "cop"] };
/** What a reader sees before choosing: the Bible in the language of the site. */
export const defaultTexts = (locale: string): readonly BibleLang[] => DEFAULT_TEXTS[locale] ?? DEFAULT_TEXTS.ar;
/** "ar", "cop" and "both" were stored by older versions; now "ar,en,cop" in any combination. */
export function parseTexts(raw: string): readonly BibleLang[] {
  const wanted = raw === "both" ? ["ar", "cop"] : raw.split(",");
  const texts = BIBLE_TEXTS.filter((t) => wanted.includes(t));
  return texts.length ? texts : DEFAULT_TEXTS.ar;
}
/** Adds or removes one text; the last one always stays. */
export function toggleText(texts: readonly BibleLang[], text: BibleLang): readonly BibleLang[] {
  const next = BIBLE_TEXTS.filter((t) => (t === text ? !texts.includes(t) : texts.includes(t)));
  return next.length ? next : texts;
}

export type BibleLayout = "verses" | "paragraph";
export const BIBLE_LAYOUT_KEY = "bible_layout";
export const parseLayout = (raw: string): BibleLayout => (raw === "verses" ? "verses" : "paragraph");

export interface ReaderBook {
  abbrev: string;
  /** Arabic name. */
  name: string;
  /** The name in the English and in the Coptic Bible, where the book is in them. */
  nameEn?: string;
  nameCop?: string;
  /** Number of chapters in each text; 0 when the book is missing from it. */
  ar: number;
  en: number;
  cop: number;
}

const COPTIC_NAMES = new Map(Object.values(COPTIC_BOOK_NAMES).map((b) => [b.abbrev, b]));
const OLD = new Set<string>(oldTestament);

export const isOldTestament = (abbrev: string): boolean => OLD.has(abbrev);
export const chapterCount = (b: ReaderBook): number => b.ar || b.en || b.cop;

/**
 * The books of the reader. The Arabic list comes first and keeps its order, because favourites and the last place
 * read are stored as positions in it; books that exist in another text only are added after it.
 */
export function mergeBooks(ar: readonly BookObj[], cop: readonly BookObj[], en: readonly BookObj[] = []): ReaderBook[] {
  const list = new Map<string, ReaderBook>();
  const add = (text: BibleLang, books: readonly BookObj[]) => {
    for (const b of books) {
      const name = bookNames[b.abbrev as keyof typeof bookNames] ?? COPTIC_NAMES.get(b.abbrev)?.arabic ?? b.name;
      const entry = list.get(b.abbrev) ?? { abbrev: b.abbrev, name: text === "ar" ? b.name : name, ar: 0, en: 0, cop: 0 };
      entry[text] = b.chapters.length;
      if (text === "en") entry.nameEn = b.name;
      if (text === "cop") entry.nameCop = COPTIC_NAMES.get(b.abbrev)?.coptic;
      list.set(b.abbrev, entry);
    }
  };
  add("ar", ar);
  add("cop", cop);
  add("en", en);
  return [...list.values()];
}

export async function loadReaderBooks(): Promise<ReaderBook[]> {
  const [ar, cop, en] = await Promise.all([
    loadBibleSkeleton("ar").catch(() => loadBible()), // falls back to Supabase
    loadBibleSkeleton("cop").catch(() => [] as BookObj[]), // Arabic alone is still a Bible
    loadBibleSkeleton("en").catch(() => [] as BookObj[]),
  ]);
  return mergeBooks(ar, cop, en);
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
export function verseRanges(verses: readonly number[], separator = "، "): string {
  const sorted = [...new Set(verses)].sort((a, b) => a - b);
  const runs: Array<[number, number]> = [];
  for (const v of sorted) {
    const last = runs[runs.length - 1];
    if (last && v === last[1] + 1) last[1] = v;
    else runs.push([v, v]);
  }
  return runs.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(separator);
}

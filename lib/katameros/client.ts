"use client";

// The readings of any date built on the device from the table and the Bible books saved for offline use, for when
// /api/readings cannot be reached. The synaxarium comes with it only when that day was opened before.
import { loadBibleBook, type BibleLang, type BookObj } from "@/lib/bible-utils";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { getLiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { resolveKatameros, type KatamerosTable } from "./lectionary";
import { booksOf, dayTexts, type ChapterOf } from "./text";

async function chaptersOf(lang: BibleLang, books: string[]): Promise<{ chapterOf: ChapterOf; missing: boolean }> {
  const loaded = new Map<string, BookObj>();
  let missing = false;
  await Promise.all(
    books.map(async (book) => {
      try {
        loaded.set(book, await loadBibleBook(lang, book));
      } catch {
        missing = true; // not saved on this device (or, in Coptic, a book the manuscripts lack)
      }
    }),
  );
  const chapterOf: ChapterOf = (book, chapter) => loaded.get(book)?.chapters[chapter - 1]?.map((v) => ({ verse: v.verse, text: v.text_vocalized, last: v.last })) ?? null;
  return { chapterOf, missing };
}

/** Same shape as /api/readings. Throws when the Arabic books of the day are not on the device. */
export async function readingsOnDevice(date: Date) {
  const res = await fetchWithTimeout("/data/katameros.json");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const table = (await res.json()) as KatamerosTable;
  const day = resolveKatameros(table, date.getFullYear(), date.getMonth() + 1, date.getDate());
  if (!day) throw new Error("no readings");
  const books = booksOf(day);
  const [ar, en, cop] = await Promise.all((["ar", "en", "cop"] as const).map((lang) => chaptersOf(lang, books)));
  if (ar.missing) throw new Error("Bible not saved");
  const context = getLiturgicalDay(date);
  return {
    title: context.nameAr,
    titleEn: context.nameEn,
    season: context.season,
    dayTune: context.tune,
    ...dayTexts(day, { ar: ar.chapterOf, en: en.chapterOf, cop: cop.chapterOf }),
    synaxarium: [],
  };
}

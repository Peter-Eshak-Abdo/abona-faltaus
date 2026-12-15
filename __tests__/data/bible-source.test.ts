// The bundled Arabic Bible is read by the reader (chunks), /api/readings (by abbreviation) and the
// chatbot's verse citations. Its labels were once shifted from Esther to Malachi (Isaiah's text was
// titled "Wisdom", Lamentations "Isaiah"…), Revelation was missing and 2 Maccabees sat under "re".
import { readFileSync } from "node:fs";
import path from "node:path";
import { normalizeArabicSearch } from "@/lib/arabic-search";

type Book = { abbrev: string; chapters: Array<Array<{ verse: number; text: string }>> };
const books = JSON.parse(readFileSync(path.join(process.cwd(), "public/bible-json/bible_fixed.json"), "utf8").replace(/^﻿/, "")) as Book[];
const byAbbrev = new Map(books.map((b) => [b.abbrev, b]));
const opening = (abbrev: string) => normalizeArabicSearch(byAbbrev.get(abbrev)!.chapters[0].slice(0, 2).map((v) => v.text).join(" "));

test("every abbreviation is unique", () => {
  expect(new Set(books.map((b) => b.abbrev)).size).toBe(books.length);
});

test.each([
  ["gn", 50, "في البدء خلق الله"],
  ["es", 10, "احشويروش"],
  ["job", 42, "ايوب"],
  ["ps", 150, "طوبي للرجل"],
  ["is", 66, "اشعياء"],
  ["jr", 52, "ارميا"],
  ["la", 5, "كيف جلست وحدها"],
  ["ez", 48, "في سنه الثلاثين"],
  ["dn", 12, "يهوياقيم"],
  ["ho", 14, "هوشع"],
  ["jon", 4, "يونان"],
  ["hab", 3, "حبقوق"],
  ["hg", 2, "حجي"],
  ["zec", 14, "زكريا"],
  ["mal", 4, "ملاخي"],
  ["mt", 28, "ميلاد يسوع المسيح"],
  ["jn", 21, "في البدء كان الكلمه"],
  ["re", 22, "اعلان يسوع المسيح"],
  ["2mac", 15, "مصر"],
])("%s has %i chapters and the right opening", (abbrev, chapters, incipit) => {
  expect(byAbbrev.get(abbrev)?.chapters.length).toBe(chapters);
  expect(opening(abbrev)).toContain(incipit);
});

test("book indices of the original 66 entries never move (favorites/last-read store them)", () => {
  expect(books.slice(0, 3).map((b) => b.abbrev)).toEqual(["gn", "ex", "lv"]);
  expect(books[39].abbrev).toBe("mt");
  expect(books[64].abbrev).toBe("jude");
  expect(books[65].abbrev).toBe("2mac");
  expect(books[66].abbrev).toBe("re");
});

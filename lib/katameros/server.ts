// Server only: the Bible chunks (scripts/build-bible-chunks.mjs, prebuild) as chapters for lib/katameros/text.ts.
// The Coptic chunks already carry the verse and psalm numbers of the Arabic Bible.
import fs from "node:fs";
import path from "node:path";
import { COPTIC_BOOK_NAMES } from "@/lib/bible-books-cop";
import type { KatamerosTable } from "./lectionary";
import type { BibleVerse, Bibles, ChapterOf } from "./text";

const PUBLIC = path.join(process.cwd(), "public");
const readJson = <T>(...file: string[]) => JSON.parse(fs.readFileSync(path.join(PUBLIC, ...file), "utf8")) as T;

let table: KatamerosTable | null = null;
export const katamerosTable = () => (table ??= readJson<KatamerosTable>("data", "katameros.json"));

type Index = { books: { abbrev?: string; key?: string; file: number }[] };
type ArabicChunk = { chapters: { verse: number; text_vocalized: string }[][] };
type EnglishChunk = { chapters: string[][] };
type CopticChunk = { chMap: Record<string, Record<string, { coptic: string; last?: number }>> };

function bible(lang: keyof Bibles, read: (file: string) => (chapter: number) => BibleVerse[] | null): ChapterOf {
  let files: Map<string, number> | null = null;
  const books = new Map<string, (chapter: number) => BibleVerse[] | null>();
  return (abbrev, chapter) => {
    files ??= new Map(readJson<Index>("bible-json", "chunks", lang, "index.json").books.map((b) => [b.abbrev ?? COPTIC_BOOK_NAMES[b.key ?? ""]?.abbrev ?? b.key ?? "", b.file]));
    const file = files.get(abbrev);
    if (file === undefined) return null;
    let book = books.get(abbrev);
    if (!book) books.set(abbrev, (book = read(`${file}.json`)));
    return book(chapter);
  };
}

const ar = bible("ar", (file) => {
  const { chapters } = readJson<ArabicChunk>("bible-json", "chunks", "ar", file);
  return (n) => chapters[n - 1]?.map((v) => ({ verse: v.verse, text: v.text_vocalized })) ?? null;
});

const en = bible("en", (file) => {
  const { chapters } = readJson<EnglishChunk>("bible-json", "chunks", "en", file);
  return (n) => chapters[n - 1]?.map((text, i) => ({ verse: i + 1, text })) ?? null;
});

const cop = bible("cop", (file) => {
  const { chMap } = readJson<CopticChunk>("bible-json", "chunks", "cop", file);
  return (n) =>
    chMap[n]
      ? Object.entries(chMap[n])
          .map(([verse, v]) => ({ verse: Number(verse), text: v.coptic, last: v.last }))
          .sort((a, b) => a.verse - b.verse)
      : null;
});

export const bibles: Bibles = { ar, en, cop };

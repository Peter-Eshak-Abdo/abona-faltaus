// Server only: the Bible chunks (scripts/build-bible-chunks.mjs, prebuild) as chapters for lib/katameros/text.ts.
// The Coptic chunks already carry the verse and psalm numbers of the Arabic Bible.
import fs from "node:fs";
import path from "node:path";
import { COPTIC_BOOK_NAMES } from "@/lib/bible-books-cop";
import type { KatamerosTable } from "./lectionary";
import type { BibleVerse, Bibles, ChapterOf } from "./text";

// Whole literal folders: the build packs into the function every file these paths could name. A path that starts at
// "public" alone packed all of it (284 MB, over Vercel's 250), see scripts/check-function-size.mjs.
const CHUNKS = path.join(process.cwd(), "public", "bible-json", "chunks");
const TABLE = path.join(process.cwd(), "public", "data", "katameros.json");
const readJson = <T>(file: string) => JSON.parse(fs.readFileSync(file, "utf8")) as T;
const readChunk = <T>(lang: keyof Bibles, file: string) => readJson<T>(path.join(CHUNKS, lang, file));

let table: KatamerosTable | null = null;
export const katamerosTable = () => (table ??= readJson<KatamerosTable>(TABLE));

type Index = { books: { abbrev?: string; key?: string; file: number }[] };
type ArabicChunk = { chapters: { verse: number; text_vocalized: string }[][] };
type EnglishChunk = { chapters: string[][] };
type CopticChunk = { chMap: Record<string, Record<string, { coptic: string; last?: number }>> };

function bible(lang: keyof Bibles, read: (file: string) => (chapter: number) => BibleVerse[] | null): ChapterOf {
  let files: Map<string, number> | null = null;
  const books = new Map<string, (chapter: number) => BibleVerse[] | null>();
  return (abbrev, chapter) => {
    files ??= new Map(readChunk<Index>(lang, "index.json").books.map((b) => [b.abbrev ?? COPTIC_BOOK_NAMES[b.key ?? ""]?.abbrev ?? b.key ?? "", b.file]));
    const file = files.get(abbrev);
    if (file === undefined) return null;
    let book = books.get(abbrev);
    if (!book) books.set(abbrev, (book = read(`${file}.json`)));
    return book(chapter);
  };
}

const ar = bible("ar", (file) => {
  const { chapters } = readChunk<ArabicChunk>("ar", file);
  return (n) => chapters[n - 1]?.map((v) => ({ verse: v.verse, text: v.text_vocalized })) ?? null;
});

const en = bible("en", (file) => {
  const { chapters } = readChunk<EnglishChunk>("en", file);
  return (n) => chapters[n - 1]?.map((text, i) => ({ verse: i + 1, text })) ?? null;
});

const cop = bible("cop", (file) => {
  const { chMap } = readChunk<CopticChunk>("cop", file);
  return (n) =>
    chMap[n]
      ? Object.entries(chMap[n])
          .map(([verse, v]) => ({ verse: Number(verse), text: v.coptic, last: v.last }))
          .sort((a, b) => a.verse - b.verse)
      : null;
});

export const bibles: Bibles = { ar, en, cop };

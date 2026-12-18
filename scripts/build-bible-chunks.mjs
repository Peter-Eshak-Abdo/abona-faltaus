#!/usr/bin/env node
// scripts/build-bible-chunks.mjs — splits the monolithic offline Bibles into per-book chunks.
//
//   public/bible-json/bible_fixed.json   (18 MB, 67 books)  ->  public/bible-json/chunks/ar/{index,<n>}.json
//   + arabic_deuterocanon.json           (1 MB, 9 books)
//   public/bible-json/english_bible.json (5 MB, 76 books)   ->  public/bible-json/chunks/en/{index,<n>}.json
//   public/bible-json/coptic_bible.json  (12 MB)            ->  public/bible-json/chunks/cop/{index,<n>}.json
//                                                              (with the Arabic verse numbers, data/coptic-alignment.json)
//
// The reader downloads only index.json (a few KB) plus the book being read (~20-120 KB gzipped)
// instead of the whole Bible up front. Runs automatically before `dev` and `build`; output is
// generated (git-ignored). Deterministic: same input -> byte-identical output.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SRC = path.join(ROOT, "public", "bible-json");
const OUT = path.join(SRC, "chunks");

// Same diacritics set the app strips for search (tashkeel, superscript alef, Quranic marks, tatweel).
const TASHKEEL = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;
// Alef wasla (ٱ) is folded to plain alef so typed searches match.
const toPlain = (s = "") =>
  s.normalize("NFC").replace(TASHKEEL, "").replace(/ٱ/g, "ا").replace(/\s+/g, " ").trim();

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
}

function hashOf(obj) {
  return crypto.createHash("sha1").update(JSON.stringify(obj)).digest("hex").slice(0, 10);
}

function buildArabic() {
  // Positions in this list are stored by favourites: only ever append.
  const books = ["bible_fixed.json", "arabic_deuterocanon.json"].flatMap((f) => JSON.parse(fs.readFileSync(path.join(SRC, f), "utf8")));
  const index = [];
  books.forEach((b, n) => {
    const chapters = (b.chapters || []).map((ch) =>
      (ch || []).map((v) => {
        const vocalized = v.text_vocalized ?? v.text ?? "";
        return { verse: v.verse, text_vocalized: vocalized, text_plain: v.text_plain ?? toPlain(vocalized) };
      }),
    );
    const chunk = { abbrev: b.abbrev, chapters };
    writeJson(path.join(OUT, "ar", `${n}.json`), chunk);
    index.push({ abbrev: b.abbrev, file: n, chapters: chapters.length, v: hashOf(chunk) });
  });
  writeJson(path.join(OUT, "ar", "index.json"), { version: hashOf(index), books: index });
  return index.length;
}

/** English: the same verse numbers as the Arabic text (scripts/bible/import-english.mjs), so it is paired by number. */
function buildEnglish() {
  const { books } = JSON.parse(fs.readFileSync(path.join(SRC, "english_bible.json"), "utf8"));
  const index = books.map((b, n) => {
    writeJson(path.join(OUT, "en", `${n}.json`), b);
    return { abbrev: b.abbrev, file: n, chapters: b.chapters.length, v: hashOf(b) };
  });
  writeJson(path.join(OUT, "en", "index.json"), { version: hashOf(index), books: index });
  return index.length;
}

const isPlaceholder = (s) => !s || s === "[...]" || s === "...";

/** Gives the verses of a Coptic book the numbers of the Arabic Bible (data/coptic-alignment.json); none is lost. */
export function alignCoptic(chMap, moves = {}) {
  const out = {};
  for (const c of Object.keys(chMap).map(Number).sort((a, b) => a - b)) {
    for (const v of Object.keys(chMap[c]).map(Number).sort((a, b) => a - b)) {
      // The English gloss of the source stays behind: it is attached by number and belongs to other verses at times.
      // The New Testament of the source is set in capitals; one form throughout, so that it reads and searches alike.
      const coptic = (chMap[c][v].coptic ?? "").toLowerCase();
      if (v === 0 && isPlaceholder(coptic.trim())) continue;
      const [, toC, toV, last] = /^(\d+):(\d+)(?:-(\d+))?$/.exec(moves[`${c}:${v}`] ?? `${c}:${Math.max(1, v)}`);
      const here = (out[toC] ??= {});
      const seen = here[toV];
      const text = seen ? `${seen.coptic} ${coptic}`.trim() : coptic;
      // `last`: this Coptic verse also holds the following Arabic verses, up to that number.
      here[toV] = { coptic: text, ...((last || seen?.last) && { last: Number(last ?? seen.last) }) };
    }
  }
  return out;
}

function buildCoptic() {
  const data = JSON.parse(fs.readFileSync(path.join(SRC, "coptic_bible.json"), "utf8"));
  const moves = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "coptic-alignment.json"), "utf8"));
  const sections = ["old_testament", "old_testament_sahidic_supplements", "new_testament"];
  const index = [];
  const add = (key, chMap) => {
    const n = index.length;
    const chunk = { key, chMap };
    writeJson(path.join(OUT, "cop", `${n}.json`), chunk);
    index.push({ key, file: n, chapters: Math.max(...Object.keys(chMap).map(Number)), v: hashOf(chunk) });
  };
  for (const section of sections) {
    for (const [key, raw] of Object.entries(data[section] || {})) {
      const chMap = alignCoptic(raw, moves[key]);
      if (key === "Psalmi") {
        const { 151: last, ...psalms } = chMap; // a book of its own in the Arabic Bible
        add(key, psalms);
        add("Psalm151", { 1: last });
      } else if (key === "Daniel") {
        const chapters = Object.entries(chMap).map(([c, verses]) => [Number(c), verses]);
        add(key, Object.fromEntries(chapters.filter(([c]) => c <= 12)));
        add("DanielAdditions", Object.fromEntries(chapters.filter(([c]) => c > 12).map(([c, verses]) => [c - 12, verses])));
      } else add(key, chMap);
    }
  }
  writeJson(path.join(OUT, "cop", "index.json"), { version: hashOf(index), books: index });
  return index.length;
}

const t0 = Date.now();
const ar = buildArabic();
const en = buildEnglish();
const cop = buildCoptic();
console.log(`bible chunks: ${ar} ar + ${en} en + ${cop} cop books -> ${path.relative(ROOT, OUT)} (${Date.now() - t0} ms)`);

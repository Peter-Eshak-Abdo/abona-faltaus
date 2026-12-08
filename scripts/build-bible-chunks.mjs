#!/usr/bin/env node
// scripts/build-bible-chunks.mjs — splits the monolithic offline Bibles into per-book chunks.
//
//   public/bible-json/bible_fixed.json   (16 MB, 66 books)  ->  public/bible-json/chunks/ar/{index,<n>}.json
//   public/bible-json/coptic_bible.json  (12 MB)            ->  public/bible-json/chunks/cop/{index,<n>}.json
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
  const books = JSON.parse(fs.readFileSync(path.join(SRC, "bible_fixed.json"), "utf8"));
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

function buildCoptic() {
  const data = JSON.parse(fs.readFileSync(path.join(SRC, "coptic_bible.json"), "utf8"));
  const sections = ["old_testament", "old_testament_sahidic_supplements", "new_testament"];
  const index = [];
  let n = 0;
  for (const section of sections) {
    for (const [key, chMap] of Object.entries(data[section] || {})) {
      // Raw chapter map is kept: the client applies the same verse-0 / transliteration rules it
      // always did (lib/bible-utils.ts), so the rendered output is unchanged.
      const chunk = { key, chMap };
      writeJson(path.join(OUT, "cop", `${n}.json`), chunk);
      index.push({ key, file: n, chapters: Object.keys(chMap || {}).length, v: hashOf(chunk) });
      n++;
    }
  }
  writeJson(path.join(OUT, "cop", "index.json"), { version: hashOf(index), books: index });
  return index.length;
}

const t0 = Date.now();
const ar = buildArabic();
const cop = buildCoptic();
console.log(`bible chunks: ${ar} ar + ${cop} cop books -> ${path.relative(ROOT, OUT)} (${Date.now() - t0} ms)`);

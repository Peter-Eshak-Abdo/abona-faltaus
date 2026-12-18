#!/usr/bin/env node
// scripts/bible/import-coptic.mjs — repairs and completes public/bible-json/coptic_bible.json. Idempotent.
//
//   node scripts/bible/import-coptic.mjs <folder with the .tt files of sahidic.ot_TT.zip>
//
// Source: Coptic Scriptorium / CoptOT, Sahidic Old Testament, CC BY-SA 4.0
// (https://github.com/CopticScriptorium/corpora/tree/master/sahidic.ot).
//   1. Characters left over from an old font conversion: \' is ⲯ, the digit 0 is the numeral ⲓ̅ (ten), 6 is ⲋ̅ (six).
//      The Bohairic Psalter also lost the letter ⲯ in "soul", "psalm", "psaltery" and "sing psalms" from Psalm 70 on.
//   2. The English gloss of every Sahidic verse.
//   3. 1 and 2 Samuel, which no Bohairic manuscript has in full.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = process.argv[2];
if (!SRC) {
  console.error("usage: node scripts/bible/import-coptic.mjs <folder with the .tt files>");
  process.exit(1);
}
const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../public/bible-json/coptic_bible.json");
const bible = JSON.parse(fs.readFileSync(FILE, "utf8"));

const BOOKS = {
  "06_Joshua": "Joshua", "07_Judges": "Judges", "08_Ruth": "Ruth", "09_I_Samuel": "1Samuel", "10_II_Samuel": "2Samuel", "17_Esther": "Esther",
  "20_Proverbs": "Proverbs", "21_Ecclesiastes": "Ecclesiastes", "22_Song_of_Solomon": "Song", "67_Tobit": "Tobit", "68_Judith": "Judith",
  "70_Wisdom": "Wisdom", "71_Sirach": "Sirach", "72_Baruch": "Baruch",
};
const NEW = new Set(["1Samuel", "2Samuel"]);
const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

const supplements = bible.old_testament_sahidic_supplements;
let glosses = 0;
for (const file of fs.readdirSync(SRC).sort()) {
  const name = /^(.*)_(\d+)\.tt$/.exec(file);
  const key = name && BOOKS[name[1]];
  if (!key) continue;
  const chapter = String(Number(name[2]));
  const text = fs.readFileSync(path.join(SRC, file), "utf8");
  for (const part of text.split(/(?=<verse_n )/).slice(1)) {
    const verse = /verse_n="(\d+)"/.exec(part)?.[1];
    if (!verse) continue;
    const translation = unescape(/ translation="([^"]*)"/.exec(part)?.[1] ?? "").trim();
    const gloss = /^[.\s]*$/.test(translation) ? "" : translation;
    const words = [...part.matchAll(/<norm_group [^>]*?orig_group="([^"]*)"/g)].map((m) => m[1]);
    const coptic = unescape(words.join(" ")).trim();
    if (NEW.has(key) && coptic) ((supplements[key] ??= {})[chapter] ??= {})[verse] = { coptic, translation: gloss };
    const known = supplements[key]?.[chapter]?.[verse];
    if (known && gloss) {
      known.translation = gloss;
      glosses++;
    }
  }
}

// Combining marks may stand after any letter: ⲧⲁⲩⲭⲏ is also ⲧ̀ⲁⲩⲭⲏ.
const marks = (word) => [...word].join("[\\u0300-\\u036f]*");
const SOUL = new RegExp(`((?:${["ⲧⲁ", "ⲧⲉⲕ", "ⲧⲉϥ", "ⲧⲉⲥ", "ⲧⲉⲛ", "ⲧⲟⲩ", "ⲛⲟⲩ", "ⲛⲉⲛ", "ⲛⲓ", "ϯ", "ⲟⲩ", "ⲛⲧ", "ⲉϫⲉⲛⲧ"].map(marks).join("|")})[\\u0300-\\u036f]*)(?=ⲩⲭⲏ(?!ⲣ|ⲡ))`, "g");
const PSALM = /(?<!ⲯ)(?=ⲁⲗ(?:ⲙⲟⲥ|ⲧⲏⲣⲓⲟⲛ))/g;
const SING = /((?:ⲉⲣ|ⲁⲣⲓ)[\u0300-\u036f]*)(?=ⲁⲗⲓⲛ)/g;
const lostPsi = (s) => s.replace(SOUL, "$1ⲯ").replace(PSALM, "ⲯ").replace(SING, "$1ⲯ");
const PSI_LOST = new Set(["Psalmi", "Lamentationes", "Ionas", "Daniel"]);

const repair = (s) =>
  s
    .replace(/\\+'/g, "ⲯ")
    .replace(/(^|[^\d])0(?!\d)/g, "$1ⲓ\u0305")
    .replace(/(^|\s)6-/g, "$1ⲋ\u0305")
    .replace(/[\uFE24-\uFE26]/g, "\u0305") // half marks of a line drawn over several letters
    .replace(/\s+/g, " ")
    .trim();
let repaired = 0;
for (const section of ["old_testament", "old_testament_sahidic_supplements", "new_testament"])
  for (const [key, chapters] of Object.entries(bible[section]))
    for (const verses of Object.values(chapters))
      for (const v of Object.values(verses)) {
        const fixed = PSI_LOST.has(key) ? lostPsi(repair(v.coptic ?? "")) : repair(v.coptic ?? "");
        if (fixed !== v.coptic) repaired++;
        v.coptic = fixed;
      }

Object.assign(bible.metadata, {
  sahidic_supplement_books_count: Object.keys(supplements).length,
  sahidic_license: "CC BY-SA 4.0 — CoptOT / Coptic SCRIPTORIUM / KELLIA; English gloss: Brenton's Septuagint (public domain)",
});
// One book per line: small diffs, and 2.5 MB less than indented.
fs.writeFileSync(FILE, `${JSON.stringify(bible).replace(/"([A-Za-z0-9]+)":\{"1":\{"/g, '\n$&')}\n`);
console.log(`${glosses} glosses, ${repaired} verses repaired, ${Object.keys(supplements["1Samuel"]).length}+${Object.keys(supplements["2Samuel"]).length} chapters of Samuel`);

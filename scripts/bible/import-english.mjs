#!/usr/bin/env node
// scripts/bible/import-english.mjs — builds public/bible-json/english_bible.json, the English text of the reader.
//
//   node scripts/bible/import-english.mjs <folder with eng-kjv_vpl.txt, eng-kjv_usfx.xml, engDRA_vpl.txt, eng-web_vpl.txt>
//
// Sources (public domain, https://ebible.org/Scriptures/{eng-kjv_vpl,eng-kjv_usfx,engDRA_vpl,eng-web_vpl}.zip):
//   • King James Version for the 66 books: the Arabic Van Dyck text follows the same verse numbers (the World English
//     Bible does not: it moves Romans 16:25-27 and leaves out Acts 8:37).
//   • Douay-Rheims (Challoner) for the deuterocanonical books: the Arabic text of these books follows the Vulgate's
//     verse numbers, and so does it. Baruch 6 (Letter of Jeremiah) is from the KJV, whose numbers match there.
//   • World English Bible for Psalm 151, which neither of them has.
// Every verse therefore has the number of the Arabic verse it translates; the exceptions are written out below.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = process.argv[2];
if (!SRC) {
  console.error("usage: node scripts/bible/import-english.mjs <folder with the eBible.org files>");
  process.exit(1);
}
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8");

/** code -> chapter -> verse -> text */
function parseVpl(file) {
  const books = {};
  for (const line of read(file).split(/\r?\n/)) {
    const m = /^(\w+) (\d+):(\d+) (.*)$/.exec(line.replace(/^\uFEFF/, ""));
    if (m) ((books[m[1]] ??= {})[+m[2]] ??= {})[+m[3]] = clean(m[4]);
  }
  return books;
}
/** Paragraph signs and the brackets around supplied words are print conventions, not text. */
function clean(s) {
  return s.replace(/[¶[\]]/g, "").replace(/\s+/g, " ").replace(/ ([,.;:!?])/g, "$1").trim();
}
const kjv = parseVpl("eng-kjv_vpl.txt");
const dra = parseVpl("engDRA_vpl.txt");
const web = parseVpl("eng-web_vpl.txt");

/** The text outside the tags: what follows each "<" counts from its ">" on, so no piece of a tag can remain. */
const textOf = (xml) => xml.split("<").map((part, i) => (i ? part.slice(part.indexOf(">") + 1) : part)).join("");

// The titles of the Psalms are the start of verse 1 in the plain text; they are kept apart (the Verse of the Day
// quotes the verse, not "A Psalm of David").
const titles = {};
const usfx = read("eng-kjv_usfx.xml");
const psalter = usfx.slice(usfx.indexOf('<book id="PSA"'), usfx.indexOf('<book id="PRO"'));
for (const part of psalter.split(/<c id="/).slice(1)) {
  const chapter = Number(/^\d+/.exec(part)[0]);
  const beforeVerse = part.slice(0, part.indexOf("<v id="));
  const d = /<d [^>]*>([\s\S]*?)<\/d>/.exec(beforeVerse);
  if (!d) continue;
  const title = clean(textOf(d[1].split(/<f [\s\S]*?<\/f>/).join("")));
  const first = kjv.PSA[chapter][1];
  if (!title || !first.startsWith(title)) continue;
  titles[chapter] = title;
  kjv.PSA[chapter][1] = first.slice(title.length).trim();
}

const list = (chapter) => {
  const numbers = Object.keys(chapter).map(Number).sort((a, b) => a - b);
  numbers.forEach((n, i) => {
    if (n !== i + 1) throw new Error(`gap before verse ${n}`);
  });
  return numbers.map((n) => chapter[n]);
};
const whole = (book) => Object.keys(book).map(Number).sort((a, b) => a - b).map((c) => list(book[c]));
/** Cuts a verse in two before `second`. */
const cut = (text, second) => {
  const at = text.indexOf(second);
  if (at < 1) throw new Error(`cannot cut before "${second}"`);
  return [text.slice(0, at).trim(), text.slice(at).trim()];
};

const KJV = {
  gn: "GEN", ex: "EXO", lv: "LEV", nm: "NUM", dt: "DEU", js: "JOS", jd: "JDG", rt: "RUT", "1sm": "1SA", "2sm": "2SA",
  "1ki": "1KI", "2ki": "2KI", "1ch": "1CH", "2ch": "2CH", ezr: "EZR", ne: "NEH", es: "EST", job: "JOB", ps: "PSA", pr: "PRO",
  ec: "ECC", so: "SOL", is: "ISA", jr: "JER", la: "LAM", ez: "EZE", dn: "DAN", ho: "HOS", jl: "JOE", am: "AMO", ob: "OBA",
  jon: "JON", mic: "MIC", na: "NAH", hab: "HAB", zep: "ZEP", hg: "HAG", zec: "ZEC", mal: "MAL", mt: "MAT", mk: "MAR",
  lk: "LUK", jn: "JOH", ac: "ACT", ro: "ROM", "1co": "1CO", "2co": "2CO", ga: "GAL", ep: "EPH", php: "PHI", col: "COL",
  "1th": "1TH", "2th": "2TH", "1ti": "1TI", "2ti": "2TI", ti: "TIT", phm: "PHM", hb: "HEB", ja: "JAM", "1pe": "1PE",
  "2pe": "2PE", "1jn": "1JO", "2jn": "2JO", "3jn": "3JO", jude: "JUD", re: "REV",
};

const tobit = whole(dra.TOB);
tobit[1].push([tobit[1].pop(), tobit[1].pop()].reverse().join(" ")); // Arabic 2:22 = 2:22-23
const judith = whole(dra.JDT);
judith[3].splice(4, 1, ...cut(judith[3][4], "that they should take possession")); // Arabic 4:5-6 = 4:5
const sirach = whole(dra.SIR);
sirach[28].splice(15, 2, `${sirach[28][15]} ${sirach[28][16]}`); // Arabic 29:16 = 29:16-17
const esther = [10, 11, 12, 13, 14, 15, 16].map((c) => (c === 10 ? Object.entries(dra.EST[10]).filter(([v]) => +v > 3).map(([, t]) => t) : list(dra.EST[c])));
const psalm151 = list((web.PSX ?? {})[151] ?? web.PSX[1]);
const title151 = /^This Psalm is[^.]*\.\s*/.exec(psalm151[0])[0];
psalm151[0] = psalm151[0].slice(title151.length);
psalm151.splice(6, 1, ...cut(psalm151[6], "and removed reproach")); // Arabic 151:7-8

const OTHER = {
  to: ["Douay-Rheims", tobit],
  jdt: ["Douay-Rheims", judith],
  "2es": ["Douay-Rheims", esther],
  "2ps": ["World English Bible", [psalm151], { 1: title151.trim() }],
  wi: ["Douay-Rheims", whole(dra.WIS)],
  sir: ["Douay-Rheims", sirach],
  bar: ["Douay-Rheims", [...whole(dra.BAR).slice(0, 5), list(kjv.BAR[6])]],
  "2dn": ["Douay-Rheims", [3, 13, 14].map((c) => list(dra.DAN[c]))],
  "1mac": ["Douay-Rheims", whole(dra["1MA"])],
  "2mac": ["Douay-Rheims", whole(dra["2MA"])],
};

// The books of the bundled Arabic Bible first and in its order (favourites are stored as positions), then the rest.
const arabic = JSON.parse(fs.readFileSync(path.join(ROOT, "public/bible-json/bible_fixed.json"), "utf8"));
const order = arabic.map((b) => b.abbrev);
for (const a of Object.keys(OTHER)) if (!order.includes(a)) order.push(a);
const books = order.map((abbrev) => {
  if (OTHER[abbrev]) {
    const [source, chapters, t] = OTHER[abbrev];
    return { abbrev, source, ...(t && { titles: t }), chapters };
  }
  const code = KJV[abbrev];
  return { abbrev, source: "King James Version", ...(abbrev === "ps" && { titles }), chapters: whole(kjv[code]) };
});

const out = path.join(ROOT, "public/bible-json/english_bible.json");
fs.writeFileSync(out, `${JSON.stringify({ license: "Public domain", origin: "https://ebible.org", books }).replaceAll('{"abbrev"', '\n{"abbrev"')}\n`);
const verses = books.reduce((n, b) => n + b.chapters.reduce((m, c) => m + c.length, 0), 0);
console.log(`${books.length} books, ${verses} verses, ${Object.keys(titles).length} psalm titles -> ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1e6).toFixed(1)} MB)`);

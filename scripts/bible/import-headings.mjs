// scripts/bible/import-headings.mjs — the titles of the sections inside the chapters («راحة لشعب الله» before Hebrews 4:1).
//
//   npm run bible:headings                       both languages from their open sources (downloads them)
//   npm run bible:headings -- ar <file|folder>   one language from files you have: USFM (*.usfm), or a table (*.tsv, *.csv)
//                                                with a line per title:  HEB <tab> 4 <tab> 1 <tab> راحة لشعب الله
//                                                (book: USFM code, or its number in the site's order from 1)
//
// Arabic   Biblica® Open New Arabic Version™ 2012 (كتاب الحياة), CC BY-SA 4.0, ebible.org/Scriptures/arbnav_usfm.zip
// English  Berean Standard Bible, public domain, ebible.org/Scriptures/engbsb_usfm.zip
// data/bible/headings-<lang>.tsv, when it exists, is applied last: our own wording wins.
// Writes public/data/bible-headings/<lang>.json: { "<book>": { "<chapter>:<verse>": "title" } }.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SOURCES = { ar: "https://ebible.org/Scriptures/arbnav_usfm.zip", en: "https://ebible.org/Scriptures/engbsb_usfm.zip" };
// USFM codes and the site's own short names, in the site's order.
const CODES =
  "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD 2MA REV".split(" ");
const SITE =
  "gn ex lv nm dt js jd rt 1sm 2sm 1ki 2ki 1ch 2ch ezr ne es job ps pr ec so is jr la ez dn ho jl am ob jon mic na hab zep hg zec mal mt mk lk jn ac ro 1co 2co ga ep php col 1th 2th 1ti 2ti ti phm hb ja 1pe 2pe 1jn 2jn 3jn jude 2mac re".split(" ");
const root = process.cwd();

/** Titles of one USFM book: \s, \s1, \s2 … belong to the verse that follows them. */
export function usfmHeadings(text) {
  const code = /^\\id\s+(\w{3})/m.exec(text)?.[1];
  const out = [];
  let chapter = 0;
  let waiting = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const c = /^\\c\s+(\d+)/.exec(line);
    if (c) chapter = Number(c[1]);
    const s = /^\\s(\d?)\s+(.+)$/.exec(line);
    // Two titles in a row: the general one and the one of the passage. Keep the nearer one.
    if (s) waiting = clean(s[2]);
    const v = /\\v\s+(\d+)/.exec(line);
    if (v && waiting && chapter) {
      out.push([code, chapter, Number(v[1]), waiting]);
      waiting = null;
    }
  }
  return out;
}
const clean = (t) =>
  t
    .replace(/\\f .*?\\f\*/g, "")
    .replace(/\\\+?\w+\*?\s?/g, "")
    .replace(/\s+/g, " ")
    .trim();

export const tableHeadings = (text) =>
  text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith("#"))
    .map((l) => l.split(l.includes("\t") ? "\t" : ","))
    .map(([book, c, v, ...title]) => [/^\d+$/.test(book.trim()) ? CODES[Number(book) - 1] : book.trim().toUpperCase(), Number(c), Number(v), clean(title.join(","))])
    .filter(([book, c, v, title]) => book && c > 0 && v > 0 && title);

const readAny = (file) => (/\.usfm$/i.test(file) ? usfmHeadings : tableHeadings)(fs.readFileSync(file, "utf8"));
const filesOf = (p) => (fs.statSync(p).isDirectory() ? fs.readdirSync(p).filter((f) => /\.(usfm|tsv|csv)$/i.test(f)).map((f) => path.join(p, f)) : [p]);

async function download(url) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "headings-"));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  fs.writeFileSync(path.join(dir, "book.zip"), Buffer.from(await res.arrayBuffer()));
  execFileSync("tar", ["-xf", "book.zip"], { cwd: dir }); // bsdtar on Windows and macOS, unzip elsewhere
  return dir;
}

async function importLanguage(lang, from) {
  const rows = filesOf(from ?? (await download(SOURCES[lang]))).flatMap(readAny);
  const own = path.join(root, `data/bible/headings-${lang}.tsv`);
  if (fs.existsSync(own)) rows.push(...readAny(own));
  const out = {};
  const unknown = new Set();
  for (const [code, c, v, title] of rows) {
    const book = CODES.indexOf(code);
    if (book < 0) unknown.add(code);
    else (out[SITE[book]] ??= {})[`${c}:${v}`] = title;
  }
  const dir = path.join(root, "public/data/bible-headings");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${lang}.json`), JSON.stringify(out));
  console.log(`${lang}: ${Object.values(out).reduce((n, b) => n + Object.keys(b).length, 0)} titles in ${Object.keys(out).length} books${unknown.size ? `; not in the site: ${[...unknown].join(" ")}` : ""}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const [lang, from] = process.argv.slice(2);
  if (lang && !SOURCES[lang]) throw new Error("language: ar or en");
  for (const l of lang ? [lang] : Object.keys(SOURCES)) await importLanguage(l, from);
}

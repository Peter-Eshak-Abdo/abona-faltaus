// scripts/agpeya/build.mjs — writes public/data/agpeya/*.json: every hour of the Agpeya in Arabic, English and Coptic.
//
//   Arabic + English  data/agpeya/coptic-io (MIT, github.com/abanobmikaeel/coptic.io, commit f864f1b): same sections, same paragraphs.
//   Coptic            data/agpeya/coptic-source.json (the Coptic column of copticplace.org's Agpeya). The gospels, Psalm 118 and
//                     any psalm that is not there come from our own Bohairic Bible.
//   Gospels           our own Bibles, verse by verse.
//   The Veil          Arabic: the site's earlier text; English: our translation of it (data/agpeya/veil.json, `translated: true`).
//
// A paragraph with no Coptic in any source is left out and listed in `missing`; nothing is written from memory.
// Run: node scripts/build-bible-chunks.mjs && node scripts/agpeya/build.mjs
import fs from "node:fs";
import path from "node:path";

const read = (p) => JSON.parse(fs.readFileSync(path.join(process.cwd(), p), "utf8"));
const LANGS = ["ar", "en"];
const IO = "data/agpeya/coptic-io";
const HOURS = { baker: "prime", third: "terce", sixth: "sext", ninth: "none", sunset: "vespers", sleep: "compline", veil: "veil", midnight: "midnight" };

// ── Coptic: tidy the typing of the source ───────────────────────────────────────────────────────────────────────────
const C = "\u2C80-\u2CFF\u03E2-\u03EF"; // Coptic letters
const LOW = "ⲁⲃⲅⲇⲉⲍⲏⲑⲓⲕⲗⲙⲛⲝⲟⲡⲣⲥⲧⲩⲫⲭⲯⲱϣϥϧϩϫϭϯ";
const tidy = (t) =>
  t
    .normalize("NFD")
    .replace(/\^/g, "\u0305")
    .replace(new RegExp(`(?<=[${C}\u0300\u0305])- ?(?=[${C}])`, "g"), "") // a word cut at the end of a line
    .replace(new RegExp(`(?<=[${LOW}]\u0300?)Ⲓ`, "g"), "ⲓ")
    .replace(/ +/g, " ")
    .replace(/(?<=^|[ .,:])[\u0300\u0305]+/g, "")
    .replace(/ ([.:,])/g, "$1")
    .trim();
const source = Object.fromEntries(Object.entries(read("data/agpeya/coptic-source.json").text).map(([k, v]) => [k, tidy(v)]));

/** Position of a phrase, ignoring the marks above the letters. */
function find(text, phrase, from = 0) {
  let bare = "";
  const at = [];
  for (let i = from; i < text.length; i++) if (!/[\u0300\u0305]/.test(text[i])) { bare += text[i]; at.push(i); }
  const i = bare.indexOf(phrase.normalize("NFD").replace(/[\u0300\u0305]/g, ""));
  if (i < 0) throw new Error(`not in the source: ${phrase}`);
  return at[i];
}
/** The text from one phrase up to another (or to the end). `cuts` start new paragraphs inside it. */
function cut(hour, from, to, cuts = [], after) {
  const text = source[hour];
  const start = find(text, from, after ? find(text, after) : 0);
  const end = to ? find(text, to, start + 1) : text.length;
  const marks = [start];
  for (const c of cuts) marks.push(find(text, c, marks.at(-1) + 1));
  marks.push(end);
  return marks.slice(1).map((m, i) => text.slice(marks[i], m).trim());
}
const DOXA = tidy("Ⲇⲟⲝⲁ Ⲡⲁⲧⲣⲓ ⲕⲉ Ⲩ̀ⲓⲱ ⲕⲉ Ⲁ̀ⲅⲓⲱ Ⲡ̀ⲛⲉⲩⲙⲁⲧⲓ.");
const KENYN = tidy("Ⲕⲉ ⲛⲩⲛ ⲕⲉ ⲁ̀ⲓ̀ ⲕⲉ ⲓⲥ ⲧⲟⲩⲥ ⲉ̀ⲱ̀ⲛⲁⲥ ⲧⲱⲛ ⲉ̀ⲱ̀ⲛⲱⲛ. Ⲁ̀ⲙⲏⲛ.");
/** Litanies: the source writes the two answers between brackets, and so gives the division. */
function litany(hour, to, from = "Ⲓⲧⲁ ϫⲱ ⲛ̀ⲛⲁⲓⲧ̀ⲣⲟⲡⲁⲣⲓⲁ̀") {
  const [text] = cut(hour, from, to);
  return text
    .slice(text.indexOf(" ", find(text, "ⲛⲁⲓⲧⲣⲟⲡⲁⲣⲓⲁ")) + 1)
    .split(/\( ?((?:Ⲇⲟⲝⲁ|ⲕⲁⲓ)[^)]*)\)/)
    .map((p, i) => (i % 2 ? (p.startsWith("Ⲇ") ? DOXA : KENYN) : p.trim()));
}
const KYRIE = "Ⲕⲩⲣⲓⲉ̀ ⲉ̀ⲗⲉⲏ̀ⲥⲟⲛ";
const AFTER = "Ⲙⲉⲛⲉⲛⲥⲁ ⲉⲩⲉϫⲟⲥ";
const TAI = "ⲛⲉⲙ ⲧⲁⲓ ⲙⲉⲧⲣⲉⲙ";

const terce = litany("terce", AFTER);
const coptic = {
  opening: cut("intro", "Ϧⲉⲛ ⲫⲣⲁⲛ", "Ⲁⲣⲓⲧⲉⲛ ⲛⲉⲙⲡϣⲁ", ["Ⲟⲩⲛⲟⲩϯ", "ⲕⲩⲣⲓⲉ", "ⲇⲟⲝⲁ"]),
  "lords-prayer": cut("intro", "Ⲁⲣⲓⲧⲉⲛ ⲛⲉⲙⲡϣⲁ", "Ϯⲉⲩⲭⲏ", ["Ϫⲉ ⲡⲉⲛⲓⲱⲧ"]),
  "thanksgiving-prayer": cut("intro", "Ⲙⲁⲣⲉⲛϣⲉⲡϩⲙⲟⲧ ⲛⲧⲟⲧϥ", "Ⲡⲓⲯⲁⲗⲙⲟⲥ", ["Ⲫⲛⲏⲃ", "Ⲉⲑⲃⲉ ⲫⲁⲓ", "Ⲟⲩⲟϩ ⲙⲡⲉⲣⲉⲛⲧⲉⲛ"]),
  "prime-hour-intro": cut("prime", "Ⲡⲓϩⲩⲙⲛⲟⲥ ⲛⲧⲉ", "Ⲡⲓⲯⲁⲗⲙⲟⲥ"),
  "prime-come-let-us-worship": cut("prime", "ⲁⲙⲱⲓⲛⲓ ⲙⲁⲣⲉⲛⲟⲩⲱϣⲧ", "Ⲁⲡⲟⲥⲧⲟⲗⲟⲥ"),
  "prime-litany": litany("prime", "(ⲕⲁⲓ ⲛⲩⲛ..) Ⲡⲓϩⲱⲥ ⲛⲧⲉ"),
  gloria: cut("prime", "Ⲙⲁⲣⲉⲛϩⲱⲥ ⲛⲉⲙ", "Ⲡⲓⲧⲣⲓⲁⲥ", ["Ⲧⲉⲛϩⲱⲥ ⲉⲣⲟⲕ", "ϯⲛⲁⲥⲙⲟⲩ", "Ⲓⲥϫⲉⲛ ϫⲱⲣϩ"], "Ⲡⲓϩⲱⲥ ⲛⲧⲉ ⲛⲓⲁⲅⲅⲉⲗⲟⲥ"),
  trisagion: cut("prime", "Ⲁⲅⲓⲟⲥ ⲟⲐⲉⲟⲥ", "Ⲁⲣⲓⲧⲉⲛ ⲛⲉⲙⲡϣⲁ", ["Ⲁⲅⲓⲟⲥ ⲟⲐⲉⲟⲥ", "Ⲁⲅⲓⲟⲥ ⲟⲐⲉⲟⲥ", "Ⲇⲟⲝⲁ", "Ⲁⲅⲓⲁ", "Ⲡ⳪ ⲭⲁ", "Ⲡ⳪ ϫⲉⲙⲡϣⲓⲛⲓ", "Ⲡⲓⲁⲑⲛⲟⲃⲓ"], "Ⲡⲓⲧⲣⲓⲁⲥ ⲁⲅⲓⲟⲥ"),
  "hail-to-you": cut("prime", "Ⲭⲉⲣⲉ ⲛⲉ ⲧⲉⲛϯϩⲟ", "Ⲧⲁⲣⲭⲏ", ["Ⲭⲉⲣⲉ ⲑⲏ", "Ϯⲡⲁⲣⲑⲉⲛⲟⲥ Ⲙⲁⲣⲓⲁⲙ", "Ⲭⲉⲣⲉ ⲛⲉ ⲱ", "Ⲧⲉⲛϯϩⲟ"]),
  "creed-introduction": cut("prime", "Ⲧⲉⲛϭⲓⲥⲓ", "Ⲡⲓⲛⲁϩϯ ⲛⲞⲣ", ["ⲟⲩⲱⲟ ⲛⲁⲕ", "ⲧⲉⲛϩⲓⲱⲓϣ", "ⲕⲉ. ⲕⲉ."]),
  creed: cut("prime", "Ϧⲉⲛ ⲟⲩⲙⲉⲑⲙⲏⲓ ⲧⲉⲛⲛⲁϩϯ", AFTER, ["Ⲧⲉⲛⲛⲁϩϯ", "Ⲥⲉ ⲧⲉⲛⲛⲁϩϯ", "Ⲉⲟⲩⲓ", "Ⲧⲉⲛⲉⲣⲟⲙⲟⲗⲟⲅⲓⲛ", "Ⲧⲉⲛϫⲟⲩϣⲧ"]),
  "holy-holy-holy": cut("prime", "Ⲭⲟⲩⲁⲃ", "Ⲉⲩⲉϫⲟⲥ: ϫⲉ", ["ⲕⲁⲧⲁ ⲧⲟ ⲉⲗⲉⲟⲥ"]),
  "prime-absolution": cut("prime", "Ⲡϭⲟⲓⲥ Ⲫⲛⲟⲩϯ ⲛⲧⲉ ⲛⲓϫⲟⲙ ⲫⲏ", "Ⲕⲉ ⲟⲩⲓ ⲙⲙⲉⲧⲣⲉⲙϩⲉ", ["Ⲉⲑⲃⲉ ⲫⲁⲓ"]),
  "prime-second-absolution": cut("prime", "Ⲫⲏⲉⲑⲟⲩⲱⲣⲡ", "Ⲟⲩⲧⲱⲃϩ ϧⲉⲛ"),
  "conclusion-of-every-hour": cut("prime", "Ⲛⲁⲓ ⲛⲁⲛ Ⲫⲛⲟⲩϯ", null, ["Ⲛⲑⲟⲕ Ⲡϭⲟⲓⲥ ϣⲉⲡ"]),
  "gospel-conclusion": [cut("terce", "Ⲡⲓⲱⲟⲩ ⲫⲁ", "Ⲓⲧⲁ")[0], null],
  kyrie41: [10, 10, 10, 10, 1].map((n) => Array(n).fill(`${KYRIE}.`).join(" ")),
  "terce-hour-intro": cut("terce", "Ⲡⲓϩⲩⲙⲛⲟⲥ ⲛⲧⲉ", "Ⲡⲓⲯⲁⲗⲙⲟⲥ"),
  "terce-litany": terce,
  "terce-absolution": cut("terce", "Ⲫϯ ⲛⲧⲉ ⲙⲉⲧϣⲉⲛϩⲏⲧ", null, ["Ⲧⲉⲛϯϩⲟ ⲟⲩⲟϩ ⲧⲉⲛⲧⲱⲃϩ", "ⲟⲩⲟϩ ⲟⲩⲟⲑⲃⲉⲛ"], TAI),
  "sext-hour-intro": cut("sext", "Ⲡⲓϩⲩⲙⲛⲟⲥ ⲛⲧⲉ", "Ⲡⲓⲯⲁⲗⲙⲟⲥ"),
  "sext-litany": litany("sext", AFTER),
  "sext-absolution": cut("sext", "Ⲧⲉⲛϣⲉⲡϩⲙⲟⲧ ⲛⲧⲟⲧⲕ", null, ["Ⲟⲩⲟϩ ⲙⲟⲓ ⲛⲁⲛ"], TAI),
  "none-hour-intro": cut("none", "Ⲡⲓϩⲩⲙⲛⲟⲥ ⲛⲧⲉ", "Ⲡⲓⲯⲁⲗⲙⲟⲥ"),
  "none-litany": litany("none", AFTER),
  "none-absolution": [...cut("none", "Ⲫⲛⲟⲩϯ Ⲫⲓⲱⲧ", null, ["Ⲟⲩⲟϩ ⲙⲁⲣⲉⲥϣⲱⲡⲓ"], TAI), null],
  "vespers-hour-intro": cut("vespers", "Ⲡⲓϩⲩⲙⲛⲟⲥ ⲛⲧⲉ", "Ⲡⲓⲯⲁⲗⲙⲟⲥ"),
  "vespers-litany": litany("vespers", AFTER),
  "vespers-absolution": cut("vespers", "Ⲧⲉⲛϣⲉⲡϩⲙⲟⲧ ⲛⲧⲟⲧⲕ", null, [], TAI),
  "compline-hour-intro": cut("compline", "Ⲡⲓϩⲩⲙⲛⲟⲥ ⲛⲧⲉ", "Ⲡⲓⲯⲁⲗⲙⲟⲥ"),
  "compline-litany": litany("compline", "Ⲟⲩⲟϩ ⲉⲩⲉϫⲟⲥ Ⲁⲣⲓⲕⲁⲧⲁⲝⲓⲟⲓⲛ"),
  "compline-graciously": [...cut("compline", "Ⲁⲣⲓⲕⲁⲧⲁⲝⲓⲟⲓⲛ", AFTER, ["Ⲙⲁⲣⲉϥϣⲱⲡⲓ", "ⲥⲱⲧⲉⲙ ⲉⲣⲟⲛ", "Ⲕⲥⲙⲁⲣⲱⲟⲩⲧ", "Ⲡ⳪ ⲡⲉⲕⲛⲁⲓ", "Ⲁⲛⲟⲕ ⲁⲓϫⲟⲥ", "Ⲙⲁⲣⲉϥⲓ ⲛϫⲉ", "Ⲉϥⲉⲣϣⲁⲩ", "Ⲛⲁⲛⲉ ⲟⲩⲱⲛϩ"]), null],
  "compline-absolution": cut("compline", "Ⲡϭⲟⲓⲥ ⲛⲏⲧⲏⲣⲟⲩ", null, [], TAI),
  "veil-hour-intro": cut("veil", "Ⲡⲓϩⲩⲙⲛⲟⲥ ⲛⲧⲉ", "ⲯⲁⲗⲙⲟⲥ"),
  "veil-litany": litany("veil", "Ⲟⲩⲟϩ ⲉⲩⲉϫⲟⲥ: Ⲁⲅⲓⲟⲥ"),
  "veil-absolution": cut("veil", "Ⲫⲛⲏⲃ Ⲡϭⲟⲓⲥ", null, [], TAI),
};
coptic["midnight-opening"] = [...coptic.opening, ...coptic["lords-prayer"]];
coptic["midnight-tenouwst"] = [coptic["gospel-conclusion"][0]];
// The last three litanies of each watch are those of the third hour; the source has no Coptic for the first three.
for (const w of [1, 2, 3]) coptic[`midnight-${w}-litany`] = [null, DOXA, null, KENYN, null, KENYN, ...terce.slice(6)];

// ── Coptic psalms: numbered like the Arabic of the Agpeya ───────────────────────────────────────────────────────────
const VALUE = { ⲁ: 1, ⲃ: 2, ⲅ: 3, ⲇ: 4, ⲉ: 5, ⲍ: 7, ⲏ: 8, ⲑ: 9, ⲓ: 10, ⲕ: 20, ⲗ: 30, ⲙ: 40, ⲛ: 50, ⲝ: 60, ⲡ: 80, ϥ: 90, ⲣ: 100 };
const psalter = new Map();
for (const [hour, text] of Object.entries(source)) {
  for (const part of text.split(/Ⲡⲓⲯⲁⲗⲙⲟⲥ /).slice(1)) {
    const [, head, body] = /^((?:[ⲁ-ⲯϥ0-9’][\u0300\u0305]?)+\.?) ?(.*)$/u.exec(part) ?? [];
    if (!head) continue;
    const number = [...head.replace(/[\u0300\u0305’.]/g, "")].reduce((n, c) => n + (c === "0" ? 10 : (VALUE[c] ?? Number(c))), 0);
    const end = body.search(/ ?(?:Ⲇⲟⲝⲁ ⲥⲟⲓ|ⲇⲟⲝⲁ ⲥⲟⲓ)/);
    const verses = (end > 0 ? body.slice(0, end) : body).split(/(?:^|(?<= ))\d+ ?\. ?/).map((v) => v.trim()).filter(Boolean);
    if (!psalter.has(number) || psalter.get(number).verses.length < verses.length) psalter.set(number, { hour, verses });
  }
}

// ── Our Bibles ──────────────────────────────────────────────────────────────────────────────────────────────────────
const BOOKS = { Psalms: [18, "Psalmi"], Matthew: [39, "MAT"], Luke: [41, "LUK"], John: [42, "JHN"] };
const index = Object.fromEntries(["ar", "en", "cop"].map((l) => [l, read(`public/bible-json/chunks/${l}/index.json`).books]));
const copKey = (name) => index.cop.findIndex((b) => b.key === name);
const bookOf = (lang, name) => read(`public/bible-json/chunks/${lang}/${lang === "cop" ? index.cop[copKey(BOOKS[name][1])].file : index[lang][BOOKS[name][0]].file}.json`);
const cache = new Map();
function verse(lang, name, chapter, v) {
  const key = lang + name;
  if (!cache.has(key)) cache.set(key, bookOf(lang, name));
  const b = cache.get(key);
  const t = lang === "cop" ? b.chMap[chapter]?.[v]?.coptic : b.chapters[chapter - 1]?.[v - 1];
  return typeof t === "string" ? t : (t?.text_vocalized ?? t?.text ?? null);
}
/** The Agpeya counts the psalms like the Septuagint, our Coptic Bible like the Hebrew: [chapter, first verse, last verse]. */
function hebrew(n) {
  if (n <= 8 || n >= 148) return [n, 1, 999];
  if (n === 9) return [9, 1, 999];
  if (n === 113) return [114, 1, 999];
  if (n === 114) return [116, 1, 9];
  if (n === 115) return [116, 10, 999];
  if (n === 146) return [147, 1, 11];
  if (n === 147) return [147, 12, 999];
  return [n + 1, 1, 999];
}
const copticVerses = (chapter) => Object.keys(cache.get("copPsalms").chMap[chapter]).map(Number).sort((a, b) => a - b);
verse("cop", "Psalms", 1, 1);

/**
 * Arabic and English share their verses; the Coptic divides the same psalm differently. Neighbouring verses are joined until
 * both sides say the same thing, judged by length (Gale and Church's method). No word is lost or moved.
 */
function align(ar, en, cop, nums) {
  const bare = (t) => t.replace(/[\u0300\u0305\u064B-\u065F\s]/g, "").length;
  const A = ar.map((t, i) => bare(t) + bare(en[i]));
  const B = cop.map(bare);
  const scale = B.reduce((x, y) => x + y, 0) / A.reduce((x, y) => x + y, 0);
  const best = Array.from({ length: A.length + 1 }, () => Array(B.length + 1).fill(null));
  best[0][0] = { cost: 0 };
  for (let i = 0; i <= A.length; i++)
    for (let j = 0; j <= B.length; j++) {
      if (!best[i][j]) continue;
      for (let a = 1; a <= 6 && i + a <= A.length; a++)
        for (let b = 1; b <= 6 && j + b <= B.length; b++) {
          const x = A.slice(i, i + a).reduce((p, q) => p + q, 0) * scale;
          const y = B.slice(j, j + b).reduce((p, q) => p + q, 0);
          const cost = best[i][j].cost + (4 * (x - y) ** 2) / (x + y) + 3 * (a + b - 2);
          if (!best[i + a][j + b] || cost < best[i + a][j + b].cost) best[i + a][j + b] = { cost, a, b };
        }
    }
  const rows = [];
  for (let i = A.length, j = B.length; i > 0; ) {
    const { a, b } = best[i][j];
    i -= a;
    j -= b;
    rows.unshift({ n: nums[i], ar: ar.slice(i, i + a).join(" "), en: en.slice(i, i + a).join(" "), cop: cop.slice(j, j + b).join(" ") });
  }
  return rows;
}

// ── Put together ────────────────────────────────────────────────────────────────────────────────────────────────────
const text = (p) => (p == null ? null : (p.text ?? p));
const sections = {};
for (const lang of LANGS) {
  sections[lang] = { ...read(`${IO}/${lang}/common.json`).sections };
  for (const file of ["prime", "terce", "sext", "none", "vespers", "compline", "midnight"])
    for (const s of read(`${IO}/${lang}/${file}.json`).sections) sections[lang][s.id] = s;
}
const veil = read("data/agpeya/veil.json");
for (const lang of LANGS) for (const s of veil.sections) sections[lang][s.id] = { ...s, title: s.title[lang], content: s.content.map((c) => c[lang]) };
for (const lang of LANGS) {
  const whole = sections[lang]["midnight-1-psalm-118"];
  sections[lang]["veil-psalm-118"] = { ...whole, id: "veil-psalm-118", stanzas: 3, title: lang === "ar" ? `${whole.title} (القطع ٢٠–٢٢)` : `${whole.title} (stanzas 20–22)` };
}
const PSALM50_AR = veil.psalm50;
const missing = [];

function build(id) {
  const ar = sections.ar[id];
  const en = sections.en[id];
  if (!ar) throw new Error(`no section ${id}`);
  const kind = /psalm/.test(en.kind) ? "psalm" : en.kind;
  const base = { id, kind, title: { ar: ar.title ?? en.title, en: en.title } };
  if (ar.translated) base.translated = true;
  if (kind === "gospel") {
    const rows = [];
    for (let v = en.startVerse; v <= en.endVerse; v++)
      rows.push({ n: v, ar: verse("ar", en.book, en.chapter, v), en: verse("en", en.book, en.chapter, v), cop: verse("cop", en.book, en.chapter, v)?.normalize("NFD") });
    return { ...base, ref: { book: en.book, chapter: en.chapter, from: en.startVerse, to: en.endVerse }, rows };
  }
  if (kind === "psalm") {
    const number = en.psalmNumber;
    base.psalm = number;
    if (number === 50) {
      const cop = psalter.get(50).verses;
      const enRows = Array.from({ length: 19 }, (_, i) => verse("en", "Psalms", 51, i + 1));
      // The Coptic has the verses of the English; the parish's Arabic is divided into sentences.
      const rows = align(cop, enRows, PSALM50_AR, enRows.map((_, i) => i + 1)).map((r) => ({ n: r.n, ar: r.cop, en: r.en, cop: r.ar }));
      return { ...base, title: { ar: "المزمور الخمسون", en: "Psalm 50" }, rows };
    }
    let keep = en.verses.map((_, i) => i);
    if (ar.stanzas) keep = keep.slice(-8 * ar.stanzas);
    const arV = keep.map((i) => ar.verses[i].text);
    const enV = keep.map((i) => en.verses[i].text);
    const nums = keep.map((i) => en.verses[i].num);
    const typed = psalter.get(number)?.verses;
    // Psalm 118 is not in the source, and a few psalms there lost their verse numbers: our Bible has them all.
    if (typed && typed.length >= arV.length * 0.4 && typed.length <= arV.length * 1.5) return { ...base, rows: align(arV, enV, typed, nums) };
    base.copticFrom = "bible";
    const [chapter, first, last] = hebrew(number);
    const list = copticVerses(chapter).filter((v) => v >= first && v <= last);
    if (number === 118) {
      // Verse for verse; our Bible joins some verses, so the row takes all of them.
      const rows = [];
      keep.forEach((i, k) => {
        const n = i + 1;
        if (!rows.length || list.includes(n)) rows.push({ n: nums[k], ar: arV[k], en: enV[k], cop: verse("cop", "Psalms", chapter, n)?.normalize("NFD") });
        else Object.assign(rows.at(-1), { ar: `${rows.at(-1).ar} ${arV[k]}`, en: `${rows.at(-1).en} ${enV[k]}` });
      });
      return { ...base, rows };
    }
    return { ...base, rows: align(arV, enV, list.map((v) => verse("cop", "Psalms", chapter, v).normalize("NFD")), nums) };
  }
  const arP = ar.content.map(text);
  const enP = en.content.map(text);
  const answers = en.content.map((p) => Boolean(p?.isResponse));
  const cop = coptic[id];
  if (!cop) missing.push(id);
  else cop.forEach((p, i) => p === null && missing.push(`${id}#${i + 1}`));
  if (!cop || cop.length === arP.length)
    return { ...base, rows: arP.map((t, i) => ({ ar: t, en: enP[i], ...(cop?.[i] && { cop: cop[i] }), ...(answers[i] && { answer: true }) })) };
  return { ...base, cols: { ar: arP, en: enP, cop } };
}

const order = read(`${IO}/order.json`);
const veilOrder = veil.order;
const hours = {};
const use = new Map();
for (const [id, name] of Object.entries(HOURS)) {
  const list = id === "veil" ? veilOrder : order[name];
  const groups = [];
  let open = null;
  for (const item of list) {
    if (typeof item === "string") {
      if (!open) groups.push((open = { ids: [] }));
      open.ids.push(item === "prime-intro-psalm" ? "psalm-50" : item);
    } else {
      const g = Object.fromEntries(LANGS.map((l) => [l, read(`${IO}/${l}/midnight.json`).groups[item.group]]));
      groups.push({ title: { ar: g.ar.name, en: g.en.name }, theme: { ar: g.ar.theme, en: g.en.theme }, prayer: { ar: g.ar.prayer, en: g.en.prayer }, ids: item.order });
      open = null;
    }
  }
  hours[id] = { id, groups };
  for (const s of new Set(groups.flatMap((g) => g.ids))) use.set(s, (use.get(s) ?? 0) + 1);
}
const out = path.join(process.cwd(), "public/data/agpeya");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const built = Object.fromEntries([...use.keys()].map((id) => [id, build(id)]));
const write = (name, data) => fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(data));
write("common", { sections: Object.fromEntries([...use].filter(([, n]) => n > 1).map(([id]) => [id, built[id]])) });
for (const h of Object.values(hours)) {
  const own = new Set(h.groups.flatMap((g) => g.ids).filter((id) => use.get(id) === 1));
  write(h.id, { ...h, sections: Object.fromEntries([...own].map((id) => [id, built[id]])) });
}
const all = Object.values(built);
const noCoptic = [...new Set(missing)];
write("sources", { missingCoptic: noCoptic });
console.log(`${all.length} sections; side by side ${all.filter((s) => s.rows).length}, in columns ${all.filter((s) => s.cols).map((s) => s.id).join(" ")}`);
console.log("no Coptic:", noCoptic.join(" "));

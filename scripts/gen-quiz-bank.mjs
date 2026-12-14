// scripts/gen-quiz-bank.mjs — builds data/quiz/generated-bank.json for the Orthodox Knight quiz.
//
//   node scripts/gen-quiz-bank.mjs
//
// Every question is DERIVED from data the app already ships, so it is correct by construction:
//   bible   — "in which book is this verse?" (public/bible-json/bible_fixed.json, Van Dyck) and
//             chapter counts. Verses whose text occurs twice are skipped, and decoy books never come
//             from a family with parallel passages (Gospels, Samuel/Kings/Chronicles/Isaiah…).
//   history — Synaxarium (data/synaxarium/synaxarium_deir_elsurian.json): month / day of a
//             commemoration whose title is unique in the whole book.
//   rites   — fixed Coptic feasts and fasts, as computed by lib/coptic-liturgical-engine.ts.
//   coptic  — the Coptic alphabet (letter ⇄ name).
// The 32 hand-written questions of lib/church-quiz-bank.ts are kept as they are (hymns, dogma…).
// Output is deterministic (seeded): re-running gives the same file unless the sources change.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bookNames } from "../lib/books.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data", "quiz", "generated-bank.json");

// ── deterministic randomness ──────────────────────────────────────────────────────────────────
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261214);
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** 3 distinct decoys from `pool` (excluding the answer), shuffled in with it. */
function optionsWith(answer, pool) {
  const decoys = shuffle([...new Set(pool.filter((x) => x !== answer))]).slice(0, 3);
  if (decoys.length < 3) throw new Error(`not enough decoys for ${answer}`);
  return shuffle([answer, ...decoys]);
}

const norm = (s) =>
  String(s)
    .normalize("NFKC")
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

const POINTS = { 1: 10, 2: 20, 3: 30, 4: 40, 5: 50 };
const questions = [];
function add(q) {
  if (q.options.length !== 4 || new Set(q.options).size !== 4 || !q.options.includes(q.correctAnswer)) {
    throw new Error(`bad question ${q.id}`);
  }
  questions.push({ ...q, points: POINTS[q.level] });
}

// ── Bible ─────────────────────────────────────────────────────────────────────────────────────
const bible = JSON.parse(fs.readFileSync(path.join(ROOT, "public/bible-json/bible_fixed.json"), "utf8").replace(/^﻿/, ""));
const CANON = bible.filter((b) => b.abbrev !== "2mac");
const nameOf = (abbrev) => {
  const n = bookNames[abbrev];
  if (!n) throw new Error(`no name for ${abbrev}`);
  return n;
};

const TIER_BOOKS = {
  1: ["gn", "ex", "ps", "mt", "mk", "lk", "jn", "ac"],
  2: ["pr", "is", "dn", "jon", "rt", "1sm", "2sm", "ro", "1co", "2co", "ga", "ep", "php", "col", "hb", "1jn", "re"],
  3: ["lv", "nm", "dt", "js", "jd", "1ki", "2ki", "es", "job", "ec", "so", "jr", "ez", "1th", "2th", "1ti", "2ti", "ti", "ja", "1pe", "2pe"],
  4: ["1ch", "2ch", "ezr", "ne", "la", "ho", "jl", "am", "mic", "zec", "mal"],
  5: ["ob", "na", "hab", "zep", "hg", "phm", "2jn", "3jn", "jude"],
};
const VERSES_PER_TIER = { 1: 280, 2: 260, 3: 170, 4: 150, 5: 110 };
// Books that share (near-)identical passages: never a decoy for one another.
const FAMILIES = [
  ["mt", "mk", "lk", "jn"],
  ["1sm", "2sm", "1ki", "2ki", "1ch", "2ch", "is", "jr", "la", "ps"],
  ["ezr", "ne"],
  ["ex", "lv", "nm", "dt"],
  ["ep", "col"],
  ["2pe", "jude"],
  ["mic", "is"],
  ["1jn", "2jn", "3jn"],
  ["1ti", "2ti", "ti"],
  ["pr", "ec"],
  ["jl", "am", "ob", "jr"],
];
const related = (a) => new Set(FAMILIES.filter((f) => f.includes(a)).flat());

const textCount = new Map();
for (const b of bible) for (const ch of b.chapters) for (const v of ch) {
  const k = norm(v.text);
  textCount.set(k, (textCount.get(k) || 0) + 1);
}

const allNamesByTier = (tier) => Object.entries(TIER_BOOKS).filter(([t]) => Math.abs(Number(t) - tier) <= 1).flatMap(([, list]) => list);

for (const [tierStr, books] of Object.entries(TIER_BOOKS)) {
  const tier = Number(tierStr);
  const perBook = Math.ceil(VERSES_PER_TIER[tier] / books.length);
  for (const abbrev of books) {
    const book = CANON.find((b) => b.abbrev === abbrev);
    if (!book) throw new Error(`missing book ${abbrev}`);
    const candidates = [];
    book.chapters.forEach((ch, ci) =>
      ch.forEach((v) => {
        const plain = norm(v.text);
        if (plain.length < 45 || plain.length > 150) return;
        if (textCount.get(plain) !== 1) return; // the same words elsewhere → two right answers
        candidates.push({ ci, v });
      }),
    );
    const excluded = related(abbrev);
    const decoyPool = allNamesByTier(tier).filter((a) => a !== abbrev && !excluded.has(a)).map(nameOf);
    for (const { ci, v } of shuffle(candidates).slice(0, perBook)) {
      const answer = nameOf(abbrev);
      add({
        id: `gen-bv-${abbrev}-${ci + 1}-${v.verse}`,
        category: "bible",
        level: tier,
        question: `في أي سفر وردت هذه الآية: «${(v.text_vocalized || v.text).trim()}»؟`,
        options: optionsWith(answer, decoyPool),
        correctAnswer: answer,
        explanation: `الآية من سفر ${answer} ${ci + 1}:${v.verse} (ترجمة فان دايك).`,
      });
    }
  }
}

// Chapter counts (Van Dyck numbering).
for (const b of CANON) {
  const n = b.chapters.length;
  const tier = n >= 20 ? 3 : n >= 6 ? 4 : 5;
  const near = [n - 3, n - 2, n - 1, n + 1, n + 2, n + 3, n + 5].filter((x) => x > 0).map(String);
  add({
    id: `gen-bc-${b.abbrev}`,
    category: "bible",
    level: tier,
    question: `كم عدد أصحاحات سفر ${nameOf(b.abbrev)} (ترجمة فان دايك)؟`,
    options: optionsWith(String(n), near),
    correctAnswer: String(n),
    explanation: `سفر ${nameOf(b.abbrev)} ${n} أصحاحاً في ترجمة فان دايك.`,
  });
}

// ── Synaxarium ────────────────────────────────────────────────────────────────────────────────
const MONTHS = ["توت", "بابه", "هاتور", "كيهك", "طوبه", "أمشير", "برمهات", "برمودة", "بشنس", "بؤونة", "أبيب", "مسرى", "النسيء"];
const synax = JSON.parse(fs.readFileSync(path.join(ROOT, "data/synaxarium/synaxarium_deir_elsurian.json"), "utf8"));
const titleCount = new Map();
for (const s of synax) titleCount.set(norm(s.titleAr), (titleCount.get(norm(s.titleAr)) || 0) + 1);
const monthWords = MONTHS.map(norm);
let synaxIdx = 0;
for (const s of shuffle(synax)) {
  const title = String(s.titleAr || "").trim();
  const t = norm(title);
  if (!title || title.length > 110 || titleCount.get(t) !== 1) continue;
  if (monthWords.some((m) => t.includes(m))) continue; // the title must not give the answer away
  if (s.month < 1 || s.month > 12) continue;
  synaxIdx++;
  const month = MONTHS[s.month - 1];
  if (synaxIdx % 3 !== 0) {
    add({
      id: `gen-sx-m-${s.month}-${s.day}-${synaxIdx}`,
      category: "history",
      level: synaxIdx % 3 === 1 ? 3 : 4,
      question: `في أي شهر قبطي يذكر السنكسار: «${title}»؟`,
      options: optionsWith(month, MONTHS.slice(0, 12)),
      correctAnswer: month,
      explanation: `يُذكر في السنكسار يوم ${s.day} ${month}.`,
    });
  } else {
    const answer = `${s.day} ${month}`;
    const days = [-9, -7, -3, -2, 2, 4, 5, 9, 11].map((k) => s.day + k).filter((d) => d >= 1 && d <= 30).map((d) => `${d} ${month}`);
    add({
      id: `gen-sx-d-${s.month}-${s.day}-${synaxIdx}`,
      category: "history",
      level: 5,
      question: `في أي يوم يذكر السنكسار: «${title}»؟`,
      options: optionsWith(answer, days),
      correctAnswer: answer,
      explanation: `يُذكر في السنكسار يوم ${answer}.`,
    });
  }
}

// ── Fixed feasts and fasts (lib/coptic-liturgical-engine.ts) ──────────────────────────────────
const FEASTS = [
  ["عيد النيروز (رأس السنة القبطية)", "1 توت"],
  ["عيد الصليب المجيد", "17 توت"],
  ["عيد الغطاس المجيد", "11 طوبه"],
  ["عيد الختان", "6 طوبه"],
  ["عيد عرس قانا الجليل", "13 طوبه"],
  ["عيد دخول السيد المسيح الهيكل", "8 أمشير"],
  ["عيد البشارة المجيد", "29 برمهات"],
  ["تذكار ظهور الصليب المجيد", "10 برمهات"],
  ["عيد دخول السيد المسيح أرض مصر", "24 بشنس"],
  ["عيد التجلي", "13 مسرى"],
  ["عيد صعود جسد السيدة العذراء", "16 مسرى"],
];
const feastDates = FEASTS.map(([, d]) => d);
FEASTS.forEach(([name, date], i) =>
  add({
    id: `gen-fx-${i + 1}`,
    category: "rites",
    level: i < 4 ? 1 : 2,
    question: `في أي يوم من السنة القبطية يقع ${name}؟`,
    options: optionsWith(date, feastDates),
    correctAnswer: date,
    explanation: `${name} يوافق ${date} من كل عام.`,
  }),
);
const FASTS = [
  ["صوم السيدة العذراء", "من 1 إلى 15 مسرى"],
  ["صوم الميلاد (شهر كيهك جزء منه)", "يبدأ 16 هاتور"],
  ["أيام النيروز (الاحتفال برأس السنة)", "من 1 إلى 16 توت"],
];
const fastAnswers = [...FASTS.map(([, a]) => a), "من 1 إلى 15 بشنس", "يبدأ 1 كيهك", "من 17 إلى 30 توت"];
FASTS.forEach(([name, ans], i) =>
  add({
    id: `gen-fs-${i + 1}`,
    category: "rites",
    level: 2,
    question: `متى يكون ${name}؟`,
    options: optionsWith(ans, fastAnswers),
    correctAnswer: ans,
    explanation: `${name}: ${ans}.`,
  }),
);

// ── Coptic alphabet (Ⲋ «سو» omitted: it is used as a numeral) ─────────────────────────────────
const LETTERS = [
  ["Ⲁ", "ألفا"], ["Ⲃ", "فيتا"], ["Ⲅ", "غمّا"], ["Ⲇ", "دلتا"], ["Ⲉ", "إي"], ["Ⲍ", "زيتا"], ["Ⲏ", "إيتا"], ["Ⲑ", "ثيتا"],
  ["Ⲓ", "يوطا"], ["Ⲕ", "كابا"], ["Ⲗ", "لولا"], ["Ⲙ", "مي"], ["Ⲛ", "ني"], ["Ⲝ", "إكسي"], ["Ⲟ", "أو"], ["Ⲡ", "بي"],
  ["Ⲣ", "رو"], ["Ⲥ", "سيما"], ["Ⲧ", "طاف"], ["Ⲩ", "إبسلن"], ["Ⲫ", "في"], ["Ⲭ", "كي"], ["Ⲯ", "إبسي"], ["Ⲱ", "أوو"],
  ["Ϣ", "شاي"], ["Ϥ", "فاي"], ["Ϧ", "خاي"], ["Ϩ", "هوري"], ["Ϫ", "جنجا"], ["Ϭ", "تشيما"], ["Ϯ", "تي"],
];
LETTERS.forEach(([letter, name], i) => {
  add({
    id: `gen-cl-n-${i + 1}`,
    category: "coptic",
    level: 1,
    question: `ما اسم الحرف القبطي ( ${letter} )؟`,
    options: optionsWith(name, LETTERS.map(([, n]) => n)),
    correctAnswer: name,
    explanation: `الحرف ${letter} اسمه «${name}».`,
  });
  add({
    id: `gen-cl-l-${i + 1}`,
    category: "coptic",
    level: 2,
    question: `أي حرف قبطي اسمه «${name}»؟`,
    options: optionsWith(letter, LETTERS.map(([l]) => l)),
    correctAnswer: letter,
    explanation: `«${name}» هو الحرف ${letter}.`,
  });
});

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(questions) + "\n");
const byTier = {};
for (const q of questions) byTier[q.level] = (byTier[q.level] || 0) + 1;
console.log(`wrote ${questions.length} questions to ${path.relative(ROOT, OUT)}`, byTier);

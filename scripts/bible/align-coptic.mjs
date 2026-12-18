#!/usr/bin/env node
// scripts/bible/align-coptic.mjs — which Coptic verse is which Arabic / English verse.
//
// The Coptic Old Testament follows the Septuagint: the Psalms are numbered one lower from Psalm 10 on, Jeremiah, Proverbs
// and Sirach have chapters in another order, and the manuscripts cut many verses differently. The English gloss in the
// source is attached by number only, so it repeats those errors and cannot be used as a check. Instead:
//   1. The New Testament (same numbers in all three texts) teaches which Coptic letter groups go with which English
//      words; a second round adds the Old Testament verses placed with the first one, in both dialects.
//   2. Each book is aligned as one sequence (Viterbi): normally the next Coptic verse is the next English verse; two
//      verses may share one, one may cover several, and a chapter may stand elsewhere, each at a cost.
// Output: data/coptic-alignment.json (applied by scripts/build-bible-chunks.mjs)
//   { [coptic book]: { "chapter:verse": "chapter:verse" | "chapter:verse-verse" } }   only where the number changes.
// `--report` prints the accuracy on New Testament books that were left out of the learning.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const json = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const coptic = json("public/bible-json/coptic_bible.json");
const english = new Map(json("public/bible-json/english_bible.json").books.map((b) => [b.abbrev, b]));
const REPORT = process.argv.includes("--report");
const SCORES = process.argv.find((a) => a.startsWith("--scores="))?.slice(9); // file for "book:chapter:verse" -> fit, to review the weakest

const OLD = {
  Genesis: "gn", Exodus: "ex", Leviticus: "lv", Numeri: "nm", Deuteronomium: "dt", Iob: "job", Psalmi: "ps", Isaias: "is", Ieremias: "jr",
  Lamentationes: "la", Ezechiel: "ez", Daniel: "dn", Osee: "ho", Ioel: "jl", Amos: "am", Abdias: "ob", Ionas: "jon", Michaeas: "mic",
  Nahum: "na", Habacuc: "hab", Sophonias: "zep", Aggaeus: "hg", Zacharias: "zec", Malachias: "mal", Joshua: "js", Judges: "jd", Ruth: "rt",
  "1Samuel": "1sm", "2Samuel": "2sm", Esther: "es", Proverbs: "pr", Ecclesiastes: "ec", Song: "so", Tobit: "to", Judith: "jdt", Wisdom: "wi",
  Sirach: "sir", Baruch: "bar",
};
const NEW = {
  MAT: "mt", MRK: "mk", LUK: "lk", JHN: "jn", ACT: "ac", ROM: "ro", "1CO": "1co", "2CO": "2co", GAL: "ga", EPH: "ep", PHP: "php", COL: "col",
  "1TH": "1th", "2TH": "2th", "1TI": "1ti", "2TI": "2ti", TIT: "ti", PHM: "phm", HEB: "hb", JAS: "ja", "1PE": "1pe", "2PE": "2pe", "1JN": "1jn",
  "2JN": "2jn", "3JN": "3jn", JUD: "jude", REV: "re",
};
const SAHIDIC = new Set(Object.keys(coptic.old_testament_sahidic_supplements));
const raw = { ...coptic.old_testament, ...coptic.old_testament_sahidic_supplements, ...coptic.new_testament };

// ---- features -------------------------------------------------------------------------------------------------------
const STOP = new Set(
  "the and of to in a that he his for with unto be is they them i thou thee thy thine my me mine him it its shall ye you your their was were are not all which upon have has hast hath had will wilt as from said but on by an so this when then there out o if or who whom she her we us our these those into also because no what one do did let may than at am art been being shalt should would".split(" "),
);
const stem = (w) => w.replace(/(ing|eth|est|edst|ness|ed|es|s|e|y|ies|ly)$/, "").slice(0, 7);
const words = (s) => [...new Set(s.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem))];
/** Letter groups: Coptic editions join the small words to the next one in different ways, so words are no safe unit. */
function grams(s) {
  const letters = s.toLowerCase().normalize("NFD").replace(/[^\u2c80-\u2cff\u03e2-\u03ef]/g, "");
  const out = new Set();
  for (const n of [4, 6]) for (let i = 0; i + n <= letters.length; i++) out.add(letters.slice(i, i + n));
  return [...out];
}
const size = (s) => s.replace(/[^\u2c80-\u2cff\u03e2-\u03ef]/gi, "").length;

const memo = (f) => {
  const seen = new Map();
  return (k) => seen.get(k) ?? (seen.set(k, f(k)), seen.get(k));
};
const sequence = memo((key) =>
  Object.entries(raw[key])
    .sort((a, b) => a[0] - b[0])
    .flatMap(([c, verses]) =>
      Object.entries(verses)
        .sort((a, b) => a[0] - b[0])
        .filter(([v, t]) => !(key === "Psalmi" && c === "151") && size(t.coptic) > (v === "0" ? 1e9 : 0))
        .map(([v, t]) => ({ at: [Number(c), Number(v)], grams: grams(t.coptic), size: size(t.coptic) })),
    ),
);
/** The additions to Daniel are a book of their own in the Arabic Bible; here they follow as chapters 13 to 15. */
const chaptersOf = (abbrev) => (abbrev === "dn" ? [...english.get("dn").chapters, ...english.get("2dn").chapters] : english.get(abbrev).chapters);
const flat = memo((abbrev) => chaptersOf(abbrev).flatMap((c, i) => c.map((t, j) => ({ at: [i + 1, j + 1], words: words(t), size: t.length }))));

// ---- which letter groups belong to which English words ------------------------------------------------------------
function learn(pairs) {
  const nG = new Map();
  const nW = new Map();
  const both = new Map(); // word -> gram -> count
  for (const [g, w] of pairs) {
    for (const x of g) nG.set(x, (nG.get(x) ?? 0) + 1);
    for (const y of w) {
      nW.set(y, (nW.get(y) ?? 0) + 1);
      let m = both.get(y);
      if (!m) both.set(y, (m = new Map()));
      for (const x of g) m.set(x, (m.get(x) ?? 0) + 1);
    }
  }
  // letter group -> [word, strength]…: only the groups that occur in a verse are looked at.
  const byGram = new Map();
  const known = new Set();
  for (const [w, m] of both) {
    const n = nW.get(w);
    if (n < 2) continue;
    const strong = [];
    for (const [g, c] of m) {
      const d = c < 2 ? 0 : (2 * (c - 0.7)) / (nG.get(g) + n);
      if (d > 0.12) strong.push([g, d]);
    }
    if (strong.length) known.add(w);
    for (const [g, d] of strong.sort((a, b) => b[1] - a[1]).slice(0, 60)) {
      const list = byGram.get(g);
      if (list) list.push([w, d]);
      else byGram.set(g, [[w, d]]);
    }
  }
  return { byGram, known, idf: (w) => Math.log(1 + pairs.length / (nW.get(w) ?? 1)) };
}

/** The Sahidic verse numbers say which verse is missing: there, a Coptic verse never stands for its neighbour too. */
const SPLITS = new Set(["Sirach", "Wisdom", "Judith", "Tobit", "Daniel", "Psalmi", "Iob"]);
/** For each Coptic verse: how well it fits the English verses (j-span+1 … j), at [j * SPAN + span - 1]. */
const SPAN = 4;
function emissions({ byGram, known, idf }, seq, target, spans = SPAN) {
  const r = Math.min(2.2, Math.max(1, target.reduce((n, t) => n + t.size, 0) / Math.max(1, seq.reduce((n, s) => n + s.size, 0))));
  // word number -> the English verses that have it
  const ids = new Map();
  const rows = [];
  const max = new Float32Array(target.length);
  target.forEach((t, j) => {
    for (const w of t.words) {
      if (!known.has(w)) continue;
      const i = idf(w);
      max[j] += i;
      const id = ids.get(w) ?? (ids.set(w, rows.length), rows.push({ i, at: [] }) - 1);
      rows[id].at.push(j);
    }
  });
  return seq.map((s) => {
    const found = new Map(); // English word -> strength in this Coptic verse
    for (const g of s.grams) for (const [w, d] of byGram.get(g) ?? []) if (ids.has(w) && d > (found.get(w) ?? 0)) found.set(w, d);
    const sum = new Float32Array(target.length);
    for (const [w, d] of found) {
      const row = rows[ids.get(w)];
      for (const j of row.at) sum[j] += row.i * d;
    }
    const out = new Float32Array(target.length * SPAN).fill(-99);
    for (let j = 0; j < target.length; j++) {
      let hit = 0;
      let of = 4;
      let length = 12;
      for (let k = 0; k < spans && j - k >= 0 && target[j - k].at[0] === target[j].at[0]; k++) {
        hit += sum[j - k];
        of += max[j - k];
        length += target[j - k].size;
        out[j * SPAN + k] = 9 * (hit / of) - 0.9 * Math.abs(Math.log((s.size * r + 12) / length));
      }
    }
    return out;
  });
}

/** Cost of standing on the same verse as the Coptic verse before, right after it, or 1, 2, 3 verses further. */
const STEP = [-1.1, 0, -1.4, -2.2, -2.8];
const JUMP = -5;
/** The best sequence of English passages, one per Coptic verse: [last verse, number of verses - 1]. */
function viterbi(E, N, prior) {
  let best = new Float32Array(N); // best score of a path that ends at English verse j
  const back = [];
  for (let i = 0; i < E.length; i++) {
    let top = 0;
    for (let j = 1; j < N; j++) if (best[j] > best[top]) top = j;
    const next = new Float32Array(N).fill(-1e9);
    const from = new Int32Array(N);
    const span = new Uint8Array(N);
    for (let j = 0; j < N; j++) {
      const p = prior(i, j);
      for (let k = 0; k < SPAN; k++) {
        const e = E[i][j * SPAN + k];
        if (e < -90) break;
        const start = j - k;
        let score = i ? best[top] + JUMP : start === 0 ? 0 : JUMP;
        let source = top;
        if (i)
          for (let d = 0; d < STEP.length && start - d >= 0; d++)
            if (best[start - d] + STEP[d] > score) {
              score = best[start - d] + STEP[d];
              source = start - d;
            }
        score += e + p;
        if (score > next[j]) {
          next[j] = score;
          from[j] = source;
          span[j] = k;
        }
      }
    }
    back.push({ from, span });
    best = next;
  }
  let j = 0;
  for (let x = 1; x < N; x++) if (best[x] > best[j]) j = x;
  const out = [];
  for (let i = E.length - 1; i >= 0; i--) {
    out.unshift([j, back[i].span[j]]);
    j = back[i].from[j];
  }
  return out;
}

/** Psalm numbers of the Septuagint → Hebrew numbers (which the Arabic and English Bibles use). */
const PSALM = (c) => (c <= 8 || c >= 148 ? [c] : c === 9 ? [9, 10] : c === 113 ? [114, 115] : c === 114 || c === 115 ? [116] : c === 146 || c === 147 ? [147] : [c + 1]);

function align(key, abbrev, knowledge) {
  const seq = sequence(key);
  const target = flat(abbrev);
  const E = emissions(knowledge, seq, target, SPLITS.has(key) || !SAHIDIC.has(key) ? SPAN : 1);
  const prior =
    key === "Psalmi"
      ? (i, j) => (PSALM(seq[i].at[0]).includes(target[j].at[0]) ? 0 : -50)
      : (i, j) => (seq[i].at[0] === target[j].at[0] ? (seq[i].at[1] === target[j].at[1] ? 0.5 : 0.3) : 0);
  return { seq, target, E, path: viterbi(E, target.length, prior) };
}

// ---- run ----------------------------------------------------------------------------------------------------------
const newPairs = (skip = []) =>
  Object.entries(NEW)
    .filter(([k]) => !skip.includes(k))
    .flatMap(([k, a]) => {
      const en = new Map(flat(a).map((t) => [t.at.join(":"), t.words]));
      return sequence(k).map((s) => [s.grams, en.get(s.at.join(":")) ?? []]);
    })
    .filter(([g, w]) => g.length && w.length);

if (REPORT) {
  const left = ["MRK", "1CO", "JAS"];
  const knowledge = learn(newPairs(left));
  for (const k of left) {
    const { seq, target, path: p } = align(k, NEW[k], knowledge);
    const ok = seq.filter((s, i) => p[i][1] === 0 && target[p[i][0]].at.join(":") === s.at.join(":")).length;
    console.log(`left out: ${k} ${ok}/${seq.length} verses found`);
  }
}

const pairsOf = (key, r) => r.seq.map((s, i) => [s.grams, r.target.slice(r.path[i][0] - r.path[i][1], r.path[i][0] + 1).flatMap((t) => t.words), r.E[i][r.path[i][0] * SPAN + r.path[i][1]]]).filter((p) => p[2] > 0.6).map(([g, w]) => [g, w]);
const knowledge = { bohairic: learn(newPairs()) };
const bohairicKeys = Object.keys(OLD).filter((k) => !SAHIDIC.has(k));
const sahidicKeys = Object.keys(OLD).filter((k) => SAHIDIC.has(k));
const first = new Map(bohairicKeys.map((k) => [k, align(k, OLD[k], knowledge.bohairic)]));
knowledge.bohairic = learn([...newPairs(), ...bohairicKeys.flatMap((k) => pairsOf(k, first.get(k)))]);
// Sahidic has no New Testament here: it starts from its own books whose chapters have the English number of verses.
const sameLength = sahidicKeys.flatMap((k) => {
  const book = english.get(OLD[k]);
  return sequence(k).filter((s) => Math.max(...Object.keys(raw[k][s.at[0]]).map(Number)) === book.chapters[s.at[0] - 1]?.length).map((s) => [s.grams, words(book.chapters[s.at[0] - 1][s.at[1] - 1] ?? "")]);
});
knowledge.sahidic = learn([...newPairs(), ...sameLength]);
for (let round = 0; round < 2; round++) {
  const r = new Map(sahidicKeys.map((k) => [k, align(k, OLD[k], knowledge.sahidic)]));
  knowledge.sahidic = learn([...newPairs(), ...sahidicKeys.flatMap((k) => pairsOf(k, r.get(k)))]);
}

/** The Coptic words of one passage: the run of clauses around its aligned verses that fits the English best. */
function passage(key, r, chapter, verses, model) {
  const want = new Set(verses.map((v) => `${chapter}:${v}`));
  const holds = r.seq.map((s, i) => r.target.slice(r.path[i][0] - r.path[i][1], r.path[i][0] + 1).some((t) => want.has(t.at.join(":"))));
  const first = holds.indexOf(true);
  if (first < 0) return null;
  const last = holds.lastIndexOf(true);
  const texts = r.target.filter((t) => want.has(t.at.join(":")));
  const goal = [{ at: [1, 1], words: [...new Set(texts.flatMap((t) => t.words))], size: texts.reduce((n, t) => n + t.size, 0) }];
  const scale = r.target.reduce((n, t) => n + t.size, 0) / r.seq.reduce((n, s) => n + s.size, 0);
  // The best run of clauses among the aligned verses and `around` verses on each side of them.
  const best = (around) => {
    const clauses = r.seq
      .slice(Math.max(0, first - around), last + 1 + around)
      .flatMap((s) => (around ? raw[key][s.at[0]][s.at[1]].coptic.split(/(?<=[:.·;](?![.…]))\s+/) : [raw[key][s.at[0]][s.at[1]].coptic]))
      .filter((t) => size(t));
    let top = null;
    for (let a = 0; a < clauses.length; a++)
      for (let b = a; b < clauses.length; b++) {
        const text = clauses.slice(a, b + 1).join(" ");
        // The whole book's proportions, not this passage's: a half verse must look short.
        const n = size(text) * Math.min(2.2, Math.max(1, scale));
        const local = Math.min(2.2, Math.max(1, goal[0].size / size(text))) * size(text);
        const fit = emissions(model, [{ grams: grams(text), size: size(text) }], goal)[0][0] + 0.9 * Math.abs(Math.log((local + 12) / (goal[0].size + 12))) - 1.5 * Math.abs(Math.log((n + 12) / (goal[0].size + 12)));
        if (!top || fit > top.fit) top = { text, fit, length: n / goal[0].size };
      }
    return top;
  };
  const aligned = best(0);
  // Only the Psalter cuts its verses in the middle of an Arabic one; a neighbour must fit far better to win.
  const wider = key === "Psalmi" ? best(1) : null;
  return wider && aligned && wider.fit > aligned.fit + 0.7 ? { ...wider, moved: aligned.text } : aligned;
}
const PASSAGES = process.argv.find((a) => a.startsWith("--passages="))?.slice(11); // in: [{ id, book, chapter, verses }]; filled in place
const passages = PASSAGES ? JSON.parse(fs.readFileSync(PASSAGES, "utf8")) : [];

const result = {};
const scores = {};
for (const key of [...bohairicKeys, ...sahidicKeys]) {
  const model = knowledge[SAHIDIC.has(key) ? "sahidic" : "bohairic"];
  const aligned = align(key, OLD[key], model);
  const { seq, target, E, path: p } = aligned;
  for (const x of passages) if (x.book === OLD[key]) Object.assign(x, passage(key, aligned, x.chapter, x.verses, model));
  const index = new Map(target.map((t, j) => [t.at.join(":"), j]));
  const map = {};
  let moved = 0;
  let own = 0;
  let mean = 0;
  seq.forEach((s, i) => {
    const [j, k] = p[i];
    const same = index.get(s.at.join(":"));
    own += same === undefined ? -1 : E[i][same * SPAN];
    mean += E[i][j * SPAN + k];
    const place = `${target[j - k].at.join(":")}${k ? `-${target[j].at[1]}` : ""}`;
    for (let x = j - k; x <= j; x++) scores[`${OLD[key]}:${target[x].at.join(":")}`] = Math.max(scores[`${OLD[key]}:${target[x].at.join(":")}`] ?? -9, E[i][j * SPAN + k]);
    if (place === s.at.join(":")) return;
    map[s.at.join(":")] = place;
    moved++;
  });
  if (moved) result[key] = map;
  if (REPORT) console.log(`${key} ${moved}/${seq.length} moved, agreement ${(own / seq.length).toFixed(2)} → ${(mean / seq.length).toFixed(2)}`);
}
fs.writeFileSync(path.join(ROOT, "data/coptic-alignment.json"), `${JSON.stringify(result).replaceAll('},"', '},\n"')}\n`);
if (SCORES) fs.writeFileSync(SCORES, JSON.stringify(scores));
if (PASSAGES) fs.writeFileSync(PASSAGES, JSON.stringify(passages));

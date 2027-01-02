// lib/hymns.ts — the hymns, when each word of them is sung, and which slide of a service is which hymn. Pure.
//
// A hymn is one entry of public/data/hymns.json: one row for every phrase as it is sung, in four languages. Adding an entry is
// all it takes: the page, the search, the timing tool and the links on the slides of the Mass and the praise find it by itself.

export interface HymnRow {
  cop: string;
  copAr: string;
  ar: string;
  en: string;
  /** Sung so many times. */
  times?: number;
}
export interface Hymn {
  /** Its name in addresses and in the timings; never changed afterwards. */
  id: string;
  season: string;
  name: { ar: string; en: string };
  /** File name of the recording, without ".mp3". */
  src: string;
  seconds: number;
  /** Where the English words come from; "site" = translated here, not yet reviewed by a priest. */
  enFrom: string;
  hazat: string[];
  rows: HymnRow[];
  note?: { ar: string; en: string };
}

/** When something is sung: from, to (milliseconds), and which row or which Coptic word (counted through the whole hymn). */
export type Mark = [startMs: number, endMs: number, index: number];
export interface Timing {
  level: "row" | "word";
  /** Tapped by a person. `false`: estimated from the breaths of the cantor (scripts/hymns/estimate-timings.mjs). */
  exact: boolean;
  marks: Mark[];
}
export type Timings = Record<string, Timing>;

const remote = (base: string, src: string) => `${base}${encodeURIComponent(`${src}.mp3`)}`;
/** Where a recording can be had, in order. The second host is tried when the first does not answer. */
export const sourcesOf = (src: string): [string, string] => [
  remote("https://pub-08244638454a477bbf9f9548b1fdb3b5.r2.dev/al7an/", src),
  remote("https://archive.org/download/abona-faltaus-audio/", src),
];

// ---- Words ---------------------------------------------------------------------------------------------------------

export const wordsOf = (text: string): string[] => text.split(/\s+/).filter((w) => /[\p{L}]/u.test(w));

/** The row and the place in it of every Coptic word of the hymn. */
export const wordPlaces = (rows: readonly Pick<HymnRow, "cop">[]): { row: number; word: number }[] =>
  rows.flatMap((r, row) => wordsOf(r.cop).map((_, word) => ({ row, word })));

/** The word of another text of the same row that belongs to a Coptic word: the same one when they have as many, else by place. */
export const sameWord = (word: number, of: number, among: number): number => (of === among ? word : Math.min(among - 1, Math.floor(((word + 0.5) / of) * among)));

// ---- Time ----------------------------------------------------------------------------------------------------------

/** The mark that is sung at a moment; between two marks (a breath) the last one stays. */
export function markAt(marks: readonly Mark[], ms: number): number {
  let low = 0;
  let high = marks.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (marks[mid][0] <= ms) {
      found = mid;
      low = mid + 1;
    } else high = mid - 1;
  }
  return found === marks.length - 1 && found >= 0 && ms > marks[found][1] + 500 ? -1 : found;
}

export interface Position {
  row: number;
  /** Only when the hymn is timed word by word. */
  word: number | null;
}
export function positionAt(rows: readonly Pick<HymnRow, "cop">[], timing: Timing | undefined, ms: number): Position | null {
  const mark = timing?.marks[markAt(timing.marks, ms)];
  if (!timing || !mark) return null;
  return timing.level === "row" ? { row: mark[2], word: null } : (wordPlaces(rows)[mark[2]] ?? null);
}

/**
 * Where to go in the recording when a word is pressed: the time it is sung nearest to now (a phrase may come twice).
 * In a hymn that is timed by phrases, the place inside the phrase is estimated.
 */
export function timeOf(rows: readonly Pick<HymnRow, "cop">[], timing: Timing | undefined, row: number, word: number, now = 0): number | null {
  if (!timing) return null;
  const nearest = (list: Mark[]) => list.sort((a, b) => Math.abs(a[0] - now) - Math.abs(b[0] - now))[0];
  if (timing.level === "word") {
    const places = wordPlaces(rows);
    return nearest(timing.marks.filter(([, , i]) => places[i]?.row === row && places[i].word === word))?.[0] ?? nearest(timing.marks.filter(([, , i]) => places[i]?.row === row))?.[0] ?? null;
  }
  const mark = nearest(timing.marks.filter(([, , i]) => i === row));
  if (!mark) return null;
  return Math.round(mark[0] + ((mark[1] - mark[0]) * word) / Math.max(1, wordsOf(rows[row].cop).length));
}

/** What the timing tool, the database or a file gave; null when it cannot belong to this hymn. */
export function cleanTiming(value: unknown, rows: readonly Pick<HymnRow, "cop">[]): Timing | null {
  const v = value as Partial<Timing> | null;
  if (!v || typeof v !== "object" || (v.level !== "row" && v.level !== "word") || !Array.isArray(v.marks) || !v.marks.length || v.marks.length > 5000) return null;
  const count = v.level === "row" ? rows.length : wordPlaces(rows).length;
  let last = -1;
  for (const m of v.marks as unknown[]) {
    if (!Array.isArray(m) || m.length !== 3 || !m.every((x) => Number.isInteger(x) && x >= 0)) return null;
    const [from, to, index] = m as Mark;
    if (from < last || to <= from || index >= count) return null;
    last = from;
  }
  return { level: v.level, exact: v.exact === true, marks: v.marks.map(([a, b, c]) => [a, b, c] as Mark) };
}

/** From the taps of the timing tool (the start of every word or phrase) to marks. */
export const marksFromTaps = (taps: readonly { at: number; index: number }[], end: number): Mark[] =>
  taps.map(({ at, index }, i) => [Math.round(at), Math.round(Math.max(at + 1, taps[i + 1]?.at ?? end)), index]);

// ---- Which slide is which hymn ---------------------------------------------------------------------------------------

const SHORT: [RegExp, string][] = [
  [/^ⲫϯ$/, "ⲫⲛⲟⲩϯ"], [/^(?:ⲡ⳪|ⲡⲟⲥ|⳪)$/, "ⲡϭⲟⲓⲥ"], [/^ⲡ?ⲭⲥ$/, "ⲡⲓⲭⲣⲓⲥⲧⲟⲥ"], [/^ⲉⲑⲩ$/, "ⲉⲑⲟⲩⲁⲃ"], [/^ⲁⲗ$/, "ⲁⲗⲗⲏⲗⲟⲩⲓⲁ"],
];
/** Coptic reduced to its letters: no marks, no capitals, no spaces, the usual abbreviations written in full. */
export function copticKey(text: string): string {
  return text
    .normalize("NFD")
    .toLowerCase()
    .split(/[\s:;.,()[\]/-]+/)
    .map((w) => {
      const letters = w.replace(/[^\p{L}⳪]/gu, "");
      return SHORT.reduce((s, [from, to]) => s.replace(from, to), letters).replace(/^(ⲉ|ⲙ|ⲛ)(?:ⲫϯ)$/, "$1ⲫⲛⲟⲩϯ").replace(/^(ⲉ|ⲙ|ⲛ)(?:ⲡ⳪|ⲡⲟⲥ)$/, "$1ⲡϭⲟⲓⲥ");
    })
    .join("")
    .replace(/^(?:ⲁⲗⲗⲏⲗⲟⲩⲓⲁ)+/, "");
}

const LEAST = 14;
/** The first words of a hymn, by which a slide is recognised. */
export const openingOf = (hymn: Pick<Hymn, "rows">): string => copticKey(hymn.rows.slice(0, 4).map((r) => r.cop).join(" ")).slice(0, 40);

/** How many letters must change to make one text of the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/** The same opening words; the decks write a letter here and there in another way, and may cut the sentence earlier. */
function sameOpening(key: string, opening: string): boolean {
  if (key.slice(0, 4) !== opening.slice(0, 4)) return false;
  const n = Math.min(key.length, opening.length);
  return n >= LEAST && distance(key.slice(0, n), opening.slice(0, n)) <= n * 0.1;
}

export interface SlideLike {
  /** The name of the hymn, when whoever prepared the slide wrote it. */
  hymn?: string;
  verses: readonly { coptic?: string }[];
}
/** The hymn that a slide sings: the one it names, or the one whose opening words begin one of its verses. */
export function hymnOf<H extends Pick<Hymn, "id" | "rows">>(slide: SlideLike, hymns: readonly H[]): H | null {
  if (slide.hymn) return hymns.find((h) => h.id === slide.hymn) ?? null;
  for (const v of slide.verses) {
    const key = v.coptic ? copticKey(v.coptic) : "";
    const hymn = key && hymns.find((h) => sameOpening(key, openingOf(h)));
    if (hymn) return hymn;
  }
  return null;
}

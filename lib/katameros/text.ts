// Turns Katameros references into the text of the day. Shared by /api/readings (chunks read from disk) and by the
// browser without a connection (the Bible books saved on the device), so both show the same passages.
import { ARABIC_BOOKS, DB_NAME_TO_ABBREV } from "../bible-books-ar";
import { ENGLISH_BOOK_NAMES } from "../bible-books-en";
import type { KatamerosDay, PaschaHour } from "./lectionary";

/** Book ids of the table (lectionary.ts) -> short codes of our Bible. */
const BOOKS =
  "gn ex lv nm dt js jd rt 1sm 2sm 1ki 2ki 1ch 2ch ezr ne es job ps pr ec so is jr la ez dn ho jl am ob jon mic na hab zep hg zec mal mt mk lk jn ac ro 1co 2co ga ep php col 1th 2th 1ti 2ti ti phm hb ja 1pe 2pe 1jn 2jn 3jn jude re bar to jdt 1mac 2mac wi sir".split(" ");

export interface Passage {
  book: string;
  chapter: number;
  /** Inclusive range; `to` is Infinity for "to the end of the chapter". */
  from: number;
  to: number;
  /** Verses read in this order instead of a range. */
  only?: number[];
}

const END = Number.POSITIVE_INFINITY;

/** "45.3:1-31+45.4:1-3" -> its passages. Throws on a malformed reference: the table is generated and tested. */
export function parseReading(ref: string): Passage[] {
  return ref.split("+").flatMap((part): Passage[] => {
    const m = /^(\d+)\.(\d+):(?:(\d+(?:,\d+)+)|(\d+)(?:-(?:(\d+):)?(\d+|end))?)$/.exec(part);
    const book = m && BOOKS[Number(m[1]) - 1];
    if (!m || !book) throw new Error(`bad reference ${part}`);
    const chapter = Number(m[2]);
    if (m[3]) return [{ book, chapter, from: 0, to: 0, only: m[3].split(",").map(Number) }];
    const from = Number(m[4]);
    const to = m[6] === undefined ? from : m[6] === "end" ? END : Number(m[6]);
    if (!m[5]) return [{ book, chapter, from, to }];
    const last = Number(m[5]);
    const between = Array.from({ length: last - chapter - 1 }, (_, i) => ({ book, chapter: chapter + 1 + i, from: 1, to: END }));
    return [{ book, chapter, from, to: END }, ...between, { book, chapter: last, from: 1, to }];
  });
}

const ARABIC_SHORT = Object.fromEntries(ARABIC_BOOKS.map((b) => [DB_NAME_TO_ABBREV[b.key], b.short]));

const numbers = (p: Passage) => (p.only ? p.only.join(",") : p.to === END ? `${p.from}…` : p.to === p.from ? `${p.from}` : `${p.from}-${p.to}`);

/** "رومية 3:1-31، 4:1-3" */
export function referenceLabel(ref: string, lang: "ar" | "en"): string {
  const names = lang === "ar" ? ARABIC_SHORT : ENGLISH_BOOK_NAMES;
  const comma = lang === "ar" ? "، " : ", ";
  return ref
    .split("|")
    .map((reading) => {
      let book = "";
      // "4:16-5:9" is written as one range, not as its two halves.
      return reading
        .split("+")
        .map((part) => {
          const passages = parseReading(part);
          const [first] = passages;
          const last = passages[passages.length - 1];
          const text = passages.length > 1 ? `${first.chapter}:${first.from}-${last.chapter}:${last.to}` : `${first.chapter}:${numbers(first)}`;
          const label = first.book === book ? text : `${names[first.book] ?? first.book} ${text}`;
          book = first.book;
          return label;
        })
        .join(comma);
    })
    .join(lang === "ar" ? "؛ " : "; ");
}

export interface BibleVerse {
  verse: number;
  text: string;
  /** This verse also holds the following ones, up to this number (Coptic Bible). */
  last?: number;
}
/** Verses of a chapter (1-based), or null when this Bible has no such chapter. */
export type ChapterOf = (book: string, chapter: number) => BibleVerse[] | null;

/** Every book a day needs, so that a loader can fetch them first. */
export function booksOf(day: KatamerosDay): string[] {
  const refs = [...(day.pascha ?? []).flatMap((h) => [...h.ot, ...h.nt, ...h.ps, ...h.go]), ...Object.values(day.refs ?? {}).flat()];
  return [...new Set(refs.flatMap((r) => r.split("|")).flatMap(parseReading).map((p) => (p.book === "dn" && p.chapter > 12 ? "2dn" : p.book)))];
}

/** Placeholder of a verse the Coptic manuscripts lack. */
const LACUNA = /^\s*\[?\s*(?:\.\.\.|…)\s*\]?\s*$/;

/** One reading as running text: "… (1) … (2)". Separate readings ("|") are separated by a blank line. */
export function readingText(ref: string | undefined, chapterOf: ChapterOf): string {
  if (!ref) return "";
  return ref
    .split("|")
    .map((reading) =>
      parseReading(reading)
        .flatMap((p) => {
          // Daniel 13 and 14 (Susanna, Bel) are chapters 2 and 3 of "the rest of Daniel" in our Bibles.
          const verses = (p.book === "dn" && p.chapter > 12 ? chapterOf("2dn", p.chapter - 11) : chapterOf(p.book, p.chapter)) ?? [];
          const holds = (v: BibleVerse, n: number) => v.verse <= n && n <= (v.last ?? v.verse);
          const wanted = p.only
            ? [...new Set(p.only.map((n) => verses.find((v) => holds(v, n))).filter((v): v is BibleVerse => !!v))]
            : verses.filter((v) => v.verse <= p.to && (v.last ?? v.verse) >= p.from);
          return wanted.filter((v) => v.text.trim() && !LACUNA.test(v.text)).map((v) => `${v.text.trim()} (${v.last ? `${v.verse}-${v.last}` : v.verse})`);
        })
        .join(" "),
    )
    .filter(Boolean)
    .join("\n\n");
}

export const SLOTS = ["v_psalm", "v_gospel", "m_psalm", "m_gospel", "pauline", "catholic", "acts", "l_psalm", "l_gospel"] as const;
export type Slot = (typeof SLOTS)[number];
export type SlotTexts = Record<Slot, string>;
export interface Label {
  ar: string;
  en: string;
}
export interface Passages {
  ref: Label;
  ar: string;
  en: string;
  cop: string;
}
export interface Bibles {
  ar: ChapterOf;
  en: ChapterOf;
  cop: ChapterOf;
}
export interface HourReadings {
  hour: number;
  eve: boolean;
  service?: PaschaHour["service"];
  prophecies: Passages[];
  epistles: Passages[];
  psalms: Passages[];
  gospels: Passages[];
}
export interface DayTexts {
  readings: SlotTexts;
  english_readings: SlotTexts;
  coptic_readings: SlotTexts;
  refs: Partial<Record<Slot, Label>>;
  /** Prophecies before the Matins Gospel (Lent, Nineveh, Lazarus Saturday). */
  prophecies: Passages[];
  /** Prophecy at Vespers (first day of Nineveh). */
  vespers_prophecies: Passages[];
  /** Holy Week: the readings of each hour instead of the services above. */
  hours: HourReadings[];
}

/** Everything read on that day, in Arabic, English and Coptic. */
export function dayTexts(day: KatamerosDay | null, bibles: Bibles): DayTexts {
  const { v, m, l, l2, p, vp } = day?.refs ?? {};
  const slotRefs: Partial<Record<Slot, string>> = { v_psalm: v?.[0], v_gospel: v?.[1], m_psalm: m?.[0], m_gospel: m?.[1], pauline: l?.[0], catholic: l?.[1], acts: l?.[2], l_psalm: l2 ? `${l?.[3]}|${l2}` : l?.[3], l_gospel: l?.[4] };
  const label = (ref: string): Label => ({ ar: referenceLabel(ref, "ar"), en: referenceLabel(ref, "en") });
  const texts = (bible: ChapterOf) => Object.fromEntries(SLOTS.map((s) => [s, readingText(slotRefs[s], bible)])) as SlotTexts;
  const passages = (refs: string[]) => refs.flatMap((r) => r.split("|")).map((ref): Passages => ({ ref: label(ref), ar: readingText(ref, bibles.ar), en: readingText(ref, bibles.en), cop: readingText(ref, bibles.cop) }));
  const hour = (h: PaschaHour): HourReadings => ({ hour: h.hour, eve: h.eve, service: h.service, prophecies: passages(h.ot), epistles: passages(h.nt), psalms: passages(h.ps), gospels: passages(h.go) });
  return {
    readings: texts(bibles.ar),
    english_readings: texts(bibles.en),
    coptic_readings: texts(bibles.cop),
    refs: Object.fromEntries(SLOTS.flatMap((s) => (slotRefs[s] ? [[s, label(slotRefs[s])]] : []))),
    prophecies: p ? passages([p]) : [],
    vespers_prophecies: vp ? passages([vp]) : [],
    hours: (day?.pascha ?? []).map(hour),
  };
}

/**
 * Verse of the Day pool imported from assets/random.xls: data quality, reference parsing, cleaning,
 * de-duplication, deterministic Cairo-date rotation and the share → copy fallback.
 *
 * @jest-environment jsdom
 */
import fs from "fs";
import path from "path";
import { ARABIC_BOOKS, BOOK_BY_KEY, DB_NAME_TO_ABBREV, findArabicBook } from "@/lib/bible-books-ar";
import {
  cleanVerseText,
  dedupeVerses,
  normalizeForDedupe,
  parseReference,
  parseVerseList,
  splitCell,
  toAsciiDigits,
  type VerseRef,
} from "@/lib/daily-verse-import";
import { cairoDayNumber, cycleOrder, dailyVerseIndex, dayNumberToIso, pickDailyVerse, verseIn, verseShareText, verseSpeech, type DailyVerseFile } from "@/lib/daily-verse";
import { ENGLISH_BOOK_NAMES } from "@/lib/bible-books-en";
import { shareOrCopy } from "@/lib/share";

const ROOT = path.resolve(__dirname, "../..");
const pool = JSON.parse(fs.readFileSync(path.join(ROOT, "public/data/daily-verses.json"), "utf8")) as DailyVerseFile;
const coptic = JSON.parse(fs.readFileSync(path.join(ROOT, "data/daily-verses-coptic.json"), "utf8")) as { inRotation: number; retired: Array<{ id: string; reason: string }> };
const report = JSON.parse(fs.readFileSync(path.join(ROOT, "data/daily-verses-report.json"), "utf8"));

describe("daily verse pool (public/data/daily-verses.json)", () => {
  const verses = pool.verses;

  it("has every verse of the spreadsheet that survived validation and de-duplication", () => {
    expect(pool.count).toBe(verses.length);
    // 31 left the rotation (no whole Coptic text) and one wrong reference was corrected, its old id kept for saved verses.
    expect(verses.length + coptic.retired.length).toBe(report.final);
    expect(coptic.inRotation).toBe(verses.length);
    expect(report.rows).toBe(658);
    expect(verses.length).toBeGreaterThan(590);
  });

  it("has zero empty or dirty verses", () => {
    for (const v of verses) {
      expect(normalizeForDedupe(v.ar).length).toBeGreaterThan(5);
      expect(v.ar).toBe(v.ar.trim());
      expect(v.ar).not.toMatch(/[​-‏‪-‮﻿ـ]|\s{2,}|^["«»“”]|["«»“”]$/);
    }
  });

  it("has zero duplicates (exact text, normalized text or the same verse)", () => {
    const ids = new Set(verses.map((v) => v.id));
    const texts = new Set(verses.map((v) => normalizeForDedupe(v.ar)));
    const first = new Set(verses.map((v) => `${v.refs[0].book}:${v.refs[0].chapter}:${v.refs[0].verses[0]}`));
    expect(ids.size).toBe(verses.length);
    expect(texts.size).toBe(verses.length);
    expect(first.size).toBe(verses.length);
  });

  it("has only valid references (known book, positive chapter and verses, display text)", () => {
    for (const v of verses) {
      expect(v.refs.length).toBeGreaterThan(0);
      for (const r of v.refs) {
        expect(BOOK_BY_KEY[r.book]).toBeDefined();
        expect(r.chapter).toBeGreaterThan(0);
        expect(r.verses.every((n) => Number.isInteger(n) && n > 0)).toBe(true);
      }
      expect(v.ref).toContain(BOOK_BY_KEY[v.refs[0].book].short);
      expect(v.ref).toMatch(new RegExp(`${v.refs[0].chapter}: ${v.refs[0].verses[0]}`));
    }
  });

  it("documents every dropped or corrected row", () => {
    expect(report.emptyOrUnparsable).toEqual([]);
    expect(report.badReference).toEqual([]);
    expect(report.verseNotFound).toEqual([]);
    expect(report.textMismatch).toEqual([]);
    // Every removal from the spreadsheet is listed (plus the old list's repeats merged afterwards).
    expect(report.duplicates.length).toBeGreaterThanOrEqual(report.exactDuplicates + report.nearDuplicates);
    for (const d of report.duplicates) expect(d.kept).toBeTruthy();
    for (const c of report.corrected) expect(c.overlap).toBeGreaterThanOrEqual(0.8);
  });
});

describe("the same verse in Arabic, English and Coptic", () => {
  const bible = JSON.parse(fs.readFileSync(path.join(ROOT, "public/bible-json/english_bible.json"), "utf8")) as { books: Array<{ abbrev: string; chapters: string[][] }> };
  const english = Object.fromEntries(bible.books.map((b) => [b.abbrev, b.chapters]));
  /** "18:20,21-23" → [20, 21, 22, 23] */
  const listOf = (ref: string) => ref.split(",").flatMap((p) => { const [a, b = a] = p.split("-").map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });

  it("has ref, Arabic, English and Coptic for every verse in the rotation", () => {
    for (const v of pool.verses) for (const k of ["ref", "refEn", "refCoptic", "ar", "en", "coptic"] as const) expect([v.id, k, !!v[k]?.trim()]).toEqual([v.id, k, true]);
  });

  it("names the same chapter and verses in the three references", () => {
    for (const v of pool.verses) {
      const en = v.refEn.split("; ");
      const cop = v.refCoptic!.split("; ");
      expect([v.id, en.length, cop.length]).toEqual([v.id, v.refs.length, v.refs.length]);
      v.refs.forEach((r, i) => {
        expect(en[i]).toMatch(new RegExp(`^${ENGLISH_BOOK_NAMES[DB_NAME_TO_ABBREV[r.book]]} ${r.chapter}:`));
        for (const ref of [en[i], cop[i]]) {
          const [, chapter, verses] = /(\d+):([\d,-]+)$/.exec(ref)!;
          expect([v.id, Number(chapter), listOf(verses)]).toEqual([v.id, r.chapter, r.verses]);
        }
      });
    }
  });

  it("quotes exactly the English verses of the reference", () => {
    for (const v of [...pool.verses, ...pool.retired])
      expect(v.en).toBe(v.refs.map((r) => r.verses.map((n) => english[DB_NAME_TO_ABBREV[r.book]][r.chapter - 1][n - 1]).join(" ")).join(" "));
  });

  it("writes Coptic in Unicode Coptic letters only: no font-encoded text, no gaps", () => {
    for (const v of pool.verses) {
      expect(v.coptic).toMatch(/^[\u2c80-\u2cff\u03e2-\u03ef\u0300-\u036f\s.,:;·’-]+$/);
      expect(v.coptic).not.toMatch(/\.\.|[A-Za-z0-9\u0400-\u04ff]/);
    }
  });

  it("quotes New Testament Coptic by verse number from the Coptic Bible", () => {
    const john = pool.verses.find((v) => v.refEn === "John 14:6");
    if (john) expect(john.coptic).toContain("ⲁ̀ⲛⲟⲕ ⲡⲉ ⲡⲓⲙⲱⲓⲧ");
    // Psalm 22 of the Coptic Bible is Psalm 23 here: the verse is found by what it says, not by its number.
    expect(pool.verses.find((v) => v.refEn === "Psalm 23:1")!.coptic).toMatch(/^ⲡϭⲟⲓⲥ ⲡⲉⲑⲛⲁ/);
    expect(pool.verses.find((v) => v.refEn === "Psalm 118:14")!.coptic).toMatch(/^ⲧⲁϫⲟⲙ/);
  });

  it("keeps the verses without a whole Coptic text for the people who saved them, with the reason", () => {
    const rotating = new Set(pool.verses.map((v) => v.id));
    for (const r of coptic.retired) {
      expect(r.reason).toBeTruthy();
      expect(rotating.has(r.id)).toBe(false);
      expect(pool.retired.some((v) => v.id === r.id && v.ar && v.en)).toBe(true);
    }
  });

  it("shows, shares and reads each language with its own reference", () => {
    const v = pool.verses[0];
    expect(verseIn(v, "en")).toMatchObject({ dir: "ltr", ref: v.refEn });
    expect(verseIn({ ...v, coptic: undefined }, "cop")).toBeNull();
    expect(verseShareText(v)).toBe(`«${v.ar}» (${v.ref})`);
    expect(verseShareText(v, "all").split("\n\n")).toHaveLength(3);
    expect(verseSpeech(v, "en").lang).toBe("en");
    expect(verseSpeech(v, "cop").lang).toBe("ar");
  });
});

describe("reference parsing", () => {
  const p = (s: string) => parseReference(s, findArabicBook) as VerseRef[];

  it("reads abbreviations, numbered books, verse lists, ranges and several references", () => {
    expect(p("1كو 13: 4، 5؛ يو 3: 16")).toEqual([
      { book: "53-1-Corinthians", chapter: 13, verses: [4, 5] },
      { book: "50-John", chapter: 3, verses: [16] },
    ]);
    expect(p("مز 23: 1-3")).toEqual([{ book: "21-1-Psalms", chapter: 23, verses: [1, 2, 3] }]);
    expect(p("مت 25: 21؛ 23")).toEqual([
      { book: "47-Matthew", chapter: 25, verses: [21] },
      { book: "47-Matthew", chapter: 25, verses: [23] },
    ]);
  });

  it("reads Arabic-Indic digits and full book names (EC-01, EC-20)", () => {
    expect(p("(يو ٣: ١٦)")).toEqual([{ book: "50-John", chapter: 3, verses: [16] }]);
    expect(p(" سفر التكوين 26: 24 ")).toEqual([{ book: "01-Genesis", chapter: 26, verses: [24] }]);
    expect(p("يهو 4: 12")[0].book).toBe("18-judith__deu");
    expect(p("يه 1: 2")[0].book).toBe("72-Jude");
    expect(p("كو 3: 12")[0].book).toBe("58-Colossians");
    expect(toAsciiDigits("٤٨٥٨-٣٦٨١ ۴")).toBe("4858-3681 4");
  });

  it("rejects unknown books and malformed verses", () => {
    expect(parseReference("زز 1: 1", findArabicBook)).toBeNull();
    expect(parseReference("يو 3", findArabicBook)).toBeNull();
    expect(parseVerseList("5-2")).toBeNull();
    expect(parseVerseList("1-99")).toBeNull();
  });

  it("maps every abbreviation to exactly one book", () => {
    for (const b of ARABIC_BOOKS) for (const a of b.abbr) expect({ a, book: findArabicBook(a)?.key }).toEqual({ a, book: b.key });
  });
});

describe("cleaning spreadsheet cells (EC-02, EC-20)", () => {
  it("splits text from its reference, even with trailing spaces or a period", () => {
    expect(splitCell(' "أبَارِكُ الرَّبَّ" (مز 34: 1)  ')).toEqual({ text: '"أبَارِكُ الرَّبَّ"', ref: "مز 34: 1" });
    expect(splitCell("بلا مرجع")).toBeNull();
    expect(splitCell(null)).toBeNull();
  });

  it("removes invisible characters, tatweel, stray marks and quotes; fixes punctuation spacing", () => {
    expect(cleanVerseText("‏«اللهُ   مَحَبَّةٌ ,وَمَنْ يَثْبُتْ ؟»")).toBe("اللهُ مَحَبَّةٌ، وَمَنْ يَثْبُتْ؟");
    expect(cleanVerseText("سـلام")).toBe("سلام");
    expect(cleanVerseText(" َكلمة")).toBe("كلمة");
    expect(cleanVerseText("قَلْبٌٌ")).toBe("قَلْبٌ");
  });

  it("keeps the تشكيل", () => {
    expect(cleanVerseText("أَحَبَّ اللهُ")).toBe("أَحَبَّ اللهُ");
  });
});

describe("de-duplication", () => {
  const item = (text: string, chapter: number, verse: number) => ({ text, refs: [{ book: "50-John", chapter, verses: [verse] }] });

  it("drops exact and diacritic-only duplicates and keeps the longer near-duplicate", () => {
    const r = dedupeVerses([
      item("أَحَبَّ اللهُ الْعَالَمَ", 3, 16),
      item("احب الله العالم", 3, 16),
      item("لأَنَّهُ هكَذَا أَحَبَّ اللهُ الْعَالَمَ حَتَّى بَذَلَ ابْنَهُ", 3, 16),
      item("أنا هو الراعي الصالح", 10, 11),
    ]);
    expect(r.exact).toBe(1);
    expect(r.near).toBe(1);
    expect(r.kept.map((k) => k.refs[0].chapter)).toEqual([3, 10]);
    expect(r.kept[0].text).toContain("بَذَلَ");
  });
});

describe("deterministic Cairo-date rotation", () => {
  it("returns the same verse for the same day on every call", () => {
    const day = cairoDayNumber(new Date("2026-12-15T10:00:00Z"));
    expect(pickDailyVerse(pool.verses, day)).toBe(pickDailyVerse(pool.verses, day));
    expect(dailyVerseIndex(pool.verses.length, day)).toBe(dailyVerseIndex(pool.verses.length, day));
  });

  it("shows every verse once before any repeats, in every cycle", () => {
    const n = pool.verses.length;
    for (const cycle of [0, 1, 37, 1000]) {
      const seen = new Set<number>();
      for (let d = cycle * n; d < (cycle + 1) * n; d++) seen.add(dailyVerseIndex(n, d));
      expect(seen.size).toBe(n);
    }
  });

  it("never shows the same verse two days in a row across a cycle boundary", () => {
    const n = 7;
    for (let cycle = 1; cycle < 300; cycle++) expect(cycleOrder(n, cycle)[0]).not.toBe(cycleOrder(n, cycle - 1)[n - 1]);
    for (let d = 1; d < 5000; d++) expect(dailyVerseIndex(n, d)).not.toBe(dailyVerseIndex(n, d - 1));
  });

  it("rolls over at Cairo midnight, not UTC midnight (EC-03)", () => {
    // Cairo is UTC+2 in December.
    const before = cairoDayNumber(new Date("2026-12-14T21:59:59Z"));
    const after = cairoDayNumber(new Date("2026-12-14T22:00:00Z"));
    expect(after).toBe(before + 1);
    expect(dayNumberToIso(after)).toBe("2026-12-15");
    // Summer time (UTC+3): 21:00Z is already the next day in Cairo.
    expect(dayNumberToIso(cairoDayNumber(new Date("2026-07-01T21:00:00Z")))).toBe("2026-07-02");
  });

  it("handles an empty pool", () => {
    expect(pickDailyVerse([], 5)).toBeNull();
  });
});

describe("share falls back to copy (problem 21)", () => {
  const nav = navigator as Navigator & { share?: unknown; canShare?: unknown; clipboard?: unknown };
  afterEach(() => {
    Reflect.deleteProperty(nav, "share");
    Reflect.deleteProperty(nav, "canShare");
    Reflect.deleteProperty(nav, "clipboard");
  });

  it("uses the share sheet when there is one, and treats closing it as cancelled", async () => {
    nav.share = jest.fn(async () => undefined);
    expect(await shareOrCopy({ text: "آية" })).toBe("shared");
    nav.share = jest.fn(async () => {
      throw new DOMException("closed", "AbortError");
    });
    expect(await shareOrCopy({ text: "آية" })).toBe("cancelled");
  });

  it("copies when sharing is unavailable or refused", async () => {
    const writeText = jest.fn(async () => undefined);
    Object.defineProperty(nav, "clipboard", { value: { writeText }, configurable: true });
    expect(await shareOrCopy({ text: "آية", url: "https://x.example/daily-verse" })).toBe("copied");
    expect(writeText).toHaveBeenCalledWith("آية\nhttps://x.example/daily-verse");
    nav.share = jest.fn(async () => {
      throw new DOMException("no activation", "NotAllowedError");
    });
    expect(await shareOrCopy({ text: "آية" })).toBe("copied");
  });
});

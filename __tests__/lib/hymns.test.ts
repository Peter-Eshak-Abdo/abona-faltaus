// The hymns: whole texts in four languages, timings that fit them, the word that is sung, and the slides that find their hymn.
import fs from "node:fs";
import { cleanTiming, copticKey, hymnOf, markAt, marksFromTaps, positionAt, sameWord, sourcesOf, timeOf, type Hymn, type Timing, wordPlaces, wordsOf } from "@/lib/hymns";

const hymns: Hymn[] = JSON.parse(fs.readFileSync("public/data/hymns.json", "utf8")).hymns;
const timings: Record<string, Timing> = JSON.parse(fs.readFileSync("public/data/hymn-timings.json", "utf8"));

describe("the library", () => {
  it("every hymn has its words in Arabic, Coptic, Coptic in Arabic letters and English, phrase by phrase", () => {
    expect(hymns.length).toBeGreaterThanOrEqual(12);
    expect(new Set(hymns.map((h) => h.id)).size).toBe(hymns.length);
    for (const h of hymns) {
      expect([h.id, /^[a-z0-9-]+$/.test(h.id), h.rows.length > 2]).toEqual([h.id, true, true]);
      for (const r of h.rows) {
        expect([h.id, r.cop, /^[\u2c80-\u2cff\u03e2-\u03ef\u0300-\u036f\u0483-\u0487\s]+$/u.test(r.cop.normalize("NFD"))]).toEqual([h.id, r.cop, true]);
        expect([h.id, /[\u0600-\u06ff]/.test(r.ar) && /[\u0600-\u06ff]/.test(r.copAr) && /^[\x20-\x7e]+$/.test(r.en)]).toEqual([h.id, true]);
      }
      for (const sheet of h.hazat) expect([sheet, fs.existsSync(`public${sheet}`)]).toEqual([sheet, true]);
    }
  });
  it("every hymn has a timing that fits its phrases and its recording", () => {
    for (const h of hymns) {
      const t = cleanTiming(timings[h.id], h.rows);
      expect([h.id, t?.marks.length]).toEqual([h.id, h.rows.length]);
      expect(t!.marks.at(-1)![1]).toBeLessThanOrEqual((h.seconds + 1) * 1000);
    }
  });
  it("asks the first host, then the second", () => {
    expect(sourcesOf("لحن تينين").map((u) => new URL(u).host)).toEqual(["pub-08244638454a477bbf9f9548b1fdb3b5.r2.dev", "archive.org"]);
  });
});

describe("the word that is sung", () => {
  const rows = [{ cop: "Ⲁ Ⲃ" }, { cop: "Ⲅ" }];
  const word: Timing = { level: "word", exact: true, marks: [[1000, 2000, 0], [2000, 3000, 1], [3500, 5000, 2], [6000, 7000, 0]] };
  const row: Timing = { level: "row", exact: false, marks: [[1000, 3000, 0], [3000, 5000, 1]] };
  it("follows the recording, stays during a breath, and is nothing before the start and after the end", () => {
    expect([500, 1000, 1999, 2500, 3200, 4000, 6500, 9000].map((ms) => markAt(word.marks, ms))).toEqual([-1, 0, 0, 1, 1, 2, 3, -1]);
    expect(positionAt(rows, word, 2500)).toEqual({ row: 0, word: 1 });
    expect(positionAt(rows, row, 3500)).toEqual({ row: 1, word: null });
    expect(positionAt(rows, undefined, 3500)).toBeNull();
  });
  it("a press goes to the nearest time the word is sung, and inside a phrase by its place", () => {
    expect(timeOf(rows, word, 0, 0, 0)).toBe(1000);
    expect(timeOf(rows, word, 0, 0, 6800)).toBe(6000);
    expect(timeOf(rows, row, 0, 1)).toBe(2000);
    expect(timeOf(rows, undefined, 0, 0)).toBeNull();
  });
  it("finds the same word in the pronunciation, also when it is written in more or fewer words", () => {
    expect([0, 1, 2].map((i) => sameWord(i, 3, 3))).toEqual([0, 1, 2]);
    expect([0, 1, 2, 3].map((i) => sameWord(i, 4, 2))).toEqual([0, 0, 1, 1]);
    expect(wordsOf("ⲁ : ⲃ")).toEqual(["ⲁ", "ⲃ"]);
  });
  it("turns taps into marks and refuses a timing that cannot belong to the hymn", () => {
    expect(marksFromTaps([{ at: 10, index: 0 }, { at: 30, index: 1 }], 50)).toEqual([[10, 30, 0], [30, 50, 1]]);
    expect(cleanTiming(word, rows)).toEqual(word);
    for (const bad of [null, {}, { level: "word", marks: [] }, { level: "word", marks: [[0, 5, 9]] }, { level: "row", marks: [[5, 1, 0]] }, { level: "row", marks: [[5, 9, 0], [1, 9, 1]] }, { level: "row", marks: [[0, 1.5, 0]] }])
      expect(cleanTiming(bad, rows)).toBeNull();
    expect(wordPlaces(rows)).toHaveLength(3);
  });
});

describe("the slides find their hymn", () => {
  it("whatever the marks, capitals and abbreviations", () => {
    expect(copticKey("Ⲥ̀ⲙⲟⲩ ⲉ̀Ⲡ⳪ Ⲫϯ")).toBe(copticKey("ⲥⲙⲟⲩ ⲉ̀Ⲡ̀ϭⲟⲓⲥ : Ⲫ̀ⲛⲟⲩϯ"));
    expect(hymnOf({ verses: [{ coptic: "Ⲧⲉⲛⲟ̀ⲩⲱϣⲧ ⲙ̀Ⲫ̀ⲓⲱⲧ ⲙ̀ⲡⲓⲟ̀ⲩⲱⲓⲛⲓ: ⲛⲉⲙ ⲠⲉϥϢⲏⲣⲓ" }] }, hymns)?.id).toBe("ten-ouosht");
    expect(hymnOf({ verses: [{ coptic: "Ⲧⲉⲛⲟⲩⲱϣⲧ ⲙ̀ⲙⲟⲕ ⲱ̀ Ⲡⲓⲭ̀ⲣⲓⲥⲧⲟⲥ" }, {}] }, hymns)).toBeNull();
    expect(hymnOf({ hymn: "semouti", verses: [] }, hymns)?.id).toBe("semouti");
  });
  it("in the parish decks: each of the eleven hymns the decks sing, and never a Psali that only begins like one", () => {
    const found = new Map<string, Set<string>>();
    for (const file of fs.readdirSync("public/liturgy-data/decks")) {
      const deck = JSON.parse(fs.readFileSync(`public/liturgy-data/decks/${file}`, "utf8"));
      for (const s of deck.sections) {
        const hymn = hymnOf(s, hymns);
        if (hymn) found.set(hymn.id, (found.get(hymn.id) ?? new Set()).add(s.title.arabic));
      }
    }
    expect(found.size).toBe(11);
    expect([...found.values()].flatMap((s) => [...s]).filter((title) => title.includes("إبصالية"))).toEqual([]);
  });
});

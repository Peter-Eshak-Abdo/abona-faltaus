/**
 * Per-book Bible chunks must be a lossless, much smaller replacement for the monolithic JSON.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const PUB = path.join(ROOT, "public");

// Serve /public over a fake fetch so the browser loader runs unmodified in Node.
const fetched: string[] = [];
beforeAll(() => {
  execFileSync(process.execPath, [path.join(ROOT, "scripts", "build-bible-chunks.mjs")], { stdio: "ignore" });
  (globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string) => {
    fetched.push(url);
    const file = path.join(PUB, decodeURIComponent(url.split("?")[0]));
    if (!fs.existsSync(file)) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(file, "utf8")) };
  });
});
beforeEach(() => (fetched.length = 0));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const load = () => require("@/lib/bible-utils") as typeof import("@/lib/bible-utils");

const readJson = (...f: string[]) => JSON.parse(fs.readFileSync(path.join(...f), "utf8"));
const monolith: Array<{ abbrev: string; chapters: Array<Array<{ verse: number; text_vocalized: string }>> }> = ["bible_fixed.json", "arabic_deuterocanon.json"].flatMap((f) =>
  readJson(PUB, "bible-json", f),
);
const TASHKEEL = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/;

describe("Bible chunks (ar)", () => {
  it("skeleton lists every book with the right chapter counts and NO verses, from one tiny file", async () => {
    const { loadBibleSkeleton, isBookLoaded } = load();
    const skel = await loadBibleSkeleton("ar");
    expect(fetched).toEqual(["/bible-json/chunks/ar/index.json"]);
    expect(skel).toHaveLength(monolith.length);
    expect(skel[0].abbrev).toBe("gn"); // canonical order
    for (const b of skel) {
      const src = monolith.find((m) => m.abbrev === b.abbrev)!;
      expect(b.chapters).toHaveLength(src.chapters.length);
      expect(isBookLoaded(b)).toBe(false);
    }
  });

  it("a book chunk is identical to the monolith and adds a diacritic-free text_plain", async () => {
    const { loadBibleBook, isBookLoaded } = load();
    for (const abbrev of ["gn", "ps", "mt", "re"]) {
      const book = await loadBibleBook("ar", abbrev);
      const src = monolith.find((m) => m.abbrev === abbrev)!;
      expect(isBookLoaded(book)).toBe(true);
      expect(book.chapters.map((c) => c.map((v) => [v.verse, v.text_vocalized]))).toEqual(
        src.chapters.map((c) => c.map((v) => [v.verse, v.text_vocalized])),
      );
      for (const v of book.chapters[0]) {
        expect(v.text_plain).toBeTruthy();
        expect(v.text_plain).not.toMatch(TASHKEEL);
        expect(v.text_plain).not.toContain("ٱ");
      }
    }
  });

  it("loading a book is memoised (one request per book per session)", async () => {
    const { loadBibleBook } = load();
    await loadBibleBook("ar", "jn");
    await loadBibleBook("ar", "jn");
    expect(fetched.filter((u) => u.includes("/chunks/ar/") && !u.endsWith("index.json"))).toHaveLength(1);
  });

  it("full load (for search) returns every verse", async () => {
    const { loadBible } = load();
    const all = await loadBible();
    const total = all.reduce((n, b) => n + b.chapters.reduce((m, c) => m + c.length, 0), 0);
    expect(total).toBe(monolith.reduce((n, b) => n + b.chapters.reduce((m, c) => m + c.length, 0), 0));
  });

  it("initial payload is tiny compared with the monolith", () => {
    const gz = (f: string) => zlib.gzipSync(fs.readFileSync(f)).length;
    const monoGz = gz(path.join(PUB, "bible-json", "bible_fixed.json"));
    const idx = JSON.parse(fs.readFileSync(path.join(PUB, "bible-json", "chunks", "ar", "index.json"), "utf8"));
    const gnFile = idx.books.find((b: { abbrev: string }) => b.abbrev === "gn").file;
    const initialGz = gz(path.join(PUB, "bible-json", "chunks", "ar", "index.json")) + gz(path.join(PUB, "bible-json", "chunks", "ar", `${gnFile}.json`));
    expect(initialGz).toBeLessThan(monoGz / 10);
  });
});

describe("English Bible", () => {
  it("has the same books, chapters and verse numbers as the Arabic Bible", async () => {
    const { loadBible, loadEnglishBible } = load();
    const [ar, en] = await Promise.all([loadBible(), loadEnglishBible()]);
    expect(en).toHaveLength(76);
    expect(new Set(en.map((b) => b.abbrev))).toEqual(new Set(ar.map((b) => b.abbrev)));
    for (const a of ar) {
      const e = en.find((b) => b.abbrev === a.abbrev)!;
      expect([a.abbrev, e.chapters.length]).toEqual([a.abbrev, a.chapters.length]);
      a.chapters.forEach((verses, c) => {
        const numbers = e.chapters[c].map((v) => v.verse);
        // The Arabic Baruch 5 ends at verse 5; the English has all nine.
        if (a.abbrev === "bar" && c === 4) expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        else expect([a.abbrev, c + 1, numbers]).toEqual([a.abbrev, c + 1, verses.map((v) => v.verse)]);
      });
    }
  });

  it("has no empty, broken or marked-up verse", async () => {
    for (const b of await load().loadEnglishBible())
      for (const [c, verses] of b.chapters.entries()) {
        expect(verses.length).toBeGreaterThan(0);
        for (const v of verses) {
          const at = `${b.abbrev} ${c + 1}:${v.verse}`;
          expect([at, /^[A-Za-zÆæË-ïé0-9 .,;:!?'’‘“”()\-–—]+$/.test(v.text_plain)]).toEqual([at, true]);
          expect([at, /\s{2}|^\s|\s$/.test(v.text_plain)]).toEqual([at, false]);
        }
      }
  });

  it("reads as expected at places where numberings usually slip", async () => {
    const { loadBibleBook } = load();
    const at = async (abbrev: string, c: number, v: number) => (await loadBibleBook("en", abbrev)).chapters[c - 1].find((x) => x.verse === v)!;
    expect((await at("gn", 1, 1)).text_plain).toMatch(/^In the beginning God created/);
    expect((await at("ps", 51, 1)).text_plain).toMatch(/^Have mercy upon me, O God/);
    expect((await at("ps", 51, 1)).title).toMatch(/Psalm of David/);
    expect((await at("jl", 2, 28)).text_plain).toMatch(/pour out my spirit/);
    expect((await at("mal", 4, 2)).text_plain).toMatch(/Sun of righteousness/i);
    expect((await at("jn", 3, 16)).text_plain).toMatch(/^For God so loved the world/);
    expect((await at("re", 22, 21)).text_plain).toMatch(/grace of our Lord Jesus Christ/);
    expect((await at("sir", 1, 1)).text_plain).toMatch(/^All wisdom is from the Lord God/);
  });
});

describe("Bible chunks (cop)", () => {
  type Raw = Record<string, Record<string, Record<string, { coptic?: string }>>>;
  const letters = (s: string) => s.replace(/[^\u2c80-\u2cff\u03e2-\u03ef]/g, "");
  const GAP = /^\[?\s*(?:\.\.\.|…)?\s*\]?$/;

  it("loses no Coptic letter when the verses take the numbers of the Arabic Bible", async () => {
    const { loadCopticBible, loadBibleSkeleton, COPTIC_BOOK_NAMES } = load();
    const raw = readJson(PUB, "bible-json", "coptic_bible.json") as Record<string, Raw>;
    const books = await loadCopticBible();
    expect((await loadBibleSkeleton("cop")).map((b) => [b.abbrev, b.chapters.length])).toEqual(books.map((b) => [b.abbrev, b.chapters.length]));
    const count = new Map<string, number>();
    for (const b of books) count.set(b.abbrev, b.chapters.flat().reduce((n, v) => n + letters(v.text_plain).length, 0));
    for (const section of ["old_testament", "old_testament_sahidic_supplements", "new_testament"])
      for (const [key, chapters] of Object.entries(raw[section])) {
        const want = Object.values(chapters).flatMap((c) => Object.values(c)).reduce((n, v) => n + (GAP.test((v.coptic ?? "").trim()) ? 0 : letters(v.coptic!).length), 0);
        const { abbrev } = COPTIC_BOOK_NAMES[key];
        const got = count.get(abbrev)! + (key === "Psalmi" ? count.get("2ps")! : key === "Daniel" ? count.get("2dn")! : 0);
        expect([key, got]).toEqual([key, want]);
      }
  });

  it("stands under the Arabic verse that says the same", async () => {
    const { loadBibleBook } = load();
    const at = async (abbrev: string, c: number, v: number) => (await loadBibleBook("cop", abbrev)).chapters[c - 1].find((x) => x.verse <= v && (x.last ?? x.verse) >= v)?.text_plain;
    expect(await at("ps", 23, 1)).toMatch(/^ⲡϭⲟⲓⲥ ⲡⲉⲑⲛⲁⲁ̀ⲙⲟⲛⲓ/); // Psalm 22 in the Coptic Bible
    expect(await at("ps", 51, 10)).toContain("ⲟⲩϩⲏⲧ ⲉϥⲟⲩⲁⲃ");
    expect(await at("ps", 118, 14)).toMatch(/^ⲧⲁϫⲟⲙ/);
    expect(await at("mt", 5, 3)).toMatch(/^ⲱⲟⲩⲛⲓⲁⲧⲟⲩ ⲛⲛⲓϩⲏⲕⲓ/);
  });

  it("never points outside the Arabic Bible, and keeps a missing chapter in its place", async () => {
    const { loadCopticBible, loadBibleSkeleton } = load();
    const arabic = new Map((await loadBibleSkeleton("ar")).map((b) => [b.abbrev, b.chapters.length]));
    for (const b of await loadCopticBible()) {
      expect([b.abbrev, b.chapters.length <= arabic.get(b.abbrev)!]).toEqual([b.abbrev, true]);
      for (const c of b.chapters) expect(c.map((v) => v.verse)).toEqual([...new Set(c.map((v) => v.verse))].sort((x, y) => x - y));
    }
  });
});

describe("the reader's texts", () => {
  it("understands what older versions stored and never ends with no text", async () => {
    const { parseTexts, toggleText, defaultTexts, mergeBooks } = await import("@/lib/bible-reader");
    expect(parseTexts("both")).toEqual(["ar", "cop"]);
    expect(parseTexts("cop,ar,en")).toEqual(["ar", "en", "cop"]);
    expect(parseTexts("nonsense")).toEqual(["ar"]);
    expect(toggleText(["ar"], "en")).toEqual(["ar", "en"]);
    expect(toggleText(["ar"], "ar")).toEqual(["ar"]);
    expect(defaultTexts("en")).toEqual(["en"]);
    const { loadBibleSkeleton } = load();
    const [ar, cop, en] = await Promise.all((["ar", "cop", "en"] as const).map(loadBibleSkeleton));
    const list = mergeBooks(ar, cop, en);
    expect(list).toHaveLength(76);
    // Stored favourites are positions in this list: the first 72 are what they were before the English Bible.
    expect(list.slice(0, 2).concat(list.slice(65, 72)).map((b) => b.abbrev)).toEqual(["gn", "ex", "2mac", "re", "to", "jdt", "wi", "sir", "bar"]);
    expect(list.every((b) => b.ar === b.en)).toBe(true);
  });
});

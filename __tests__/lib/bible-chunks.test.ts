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

const monolith: Array<{ abbrev: string; chapters: Array<Array<{ verse: number; text_vocalized: string }>> }> = JSON.parse(
  fs.readFileSync(path.join(PUB, "bible-json", "bible_fixed.json"), "utf8"),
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

  it("full load (for search) returns all 31,256 verses", async () => {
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

describe("Bible chunks (cop)", () => {
  it("builds the same books as the monolith with transliteration and verse-0 rules applied", async () => {
    const { loadCopticBible, loadBibleSkeleton } = load();
    const raw = JSON.parse(fs.readFileSync(path.join(PUB, "bible-json", "coptic_bible.json"), "utf8"));
    const rawBooks = ["old_testament", "old_testament_sahidic_supplements", "new_testament"].flatMap((s) =>
      Object.entries(raw[s] || {}),
    ) as Array<[string, Record<string, Record<string, { coptic?: string }>>]>;

    const skel = await loadBibleSkeleton("cop");
    const books = await loadCopticBible();
    expect(books).toHaveLength(rawBooks.length);
    expect(skel.map((b) => b.abbrev)).toEqual(books.map((b) => b.abbrev));

    // Same verse-count rule as before: verse 0 placeholders ('' / '[...]') are dropped.
    const expected = rawBooks.reduce(
      (n, [, chMap]) =>
        n +
        Object.values(chMap).reduce(
          (m, verses) =>
            m +
            Object.entries(verses).filter(([vn, v]) => !(vn === "0" && (!(v.coptic || "").trim() || (v.coptic || "").trim() === "[...]")))
              .length,
          0,
        ),
      0,
    );
    const actual = books.reduce((n, b) => n + b.chapters.reduce((m, c) => m + c.length, 0), 0);
    expect(actual).toBe(expected);
    const v = books[0].chapters[0][0];
    expect(v.text_coptic_arabic).toBeTruthy();
  });
});

import fs from "node:fs";
import { chapterHeadings, type Headings, searchHeadings } from "@/lib/bible-headings";
import { DEFAULT_LOOK, LOOK_CHOICES, paint, parseLook, serializeLook, SIZE } from "@/lib/bible-look";
import { SYNCED_KEYS } from "@/lib/preference-sync";

describe("the look of the Bible page", () => {
  test("a look survives being stored, and only differences are written", () => {
    const look = { ...DEFAULT_LOOK, width: "full" as const, size: 50, theme: "navy" as const, headings: false };
    expect(parseLook(serializeLook(look))).toEqual(look);
    expect(serializeLook(DEFAULT_LOOK)).toBe("{}");
  });
  test("the longest look fits in the account (200 characters)", () => {
    const longest = (list: readonly string[]) => [...list].sort((a, b) => b.length - a.length)[0];
    const all = Object.fromEntries(Object.entries(LOOK_CHOICES).map(([k, v]) => [k, longest(v.slice(1))]));
    expect(JSON.stringify({ ...all, size: 56, leading: 32, headings: false }).length).toBeLessThanOrEqual(200);
    expect(SYNCED_KEYS).toContain("bible_look");
  });
  test.each(["", "null", "[]", "{", '{"width":"huge","size":"9","leading":null,"theme":7}'])("%p gives the default look", (raw) => expect(parseLook(raw)).toEqual(DEFAULT_LOOK));
  test("sizes stay between 14 and 56", () => {
    expect(SIZE).toMatchObject({ min: 14, max: 56 });
    expect([parseLook('{"size":900}').size, parseLook('{"size":-3}').size]).toEqual([56, 14]);
  });
  test("highlights are painted and removed by verse", () => {
    const on = paint({ "gn:1:1": "gold" }, "jn", 2, [16, 17], "green");
    expect(on).toEqual({ "gn:1:1": "gold", "jn:3:16": "green", "jn:3:17": "green" });
    expect(paint(on, "jn", 2, [16], null)).toEqual({ "gn:1:1": "gold", "jn:3:17": "green" });
  });
});

describe("the titles of the sections", () => {
  const load = (l: string) => JSON.parse(fs.readFileSync(`public/data/bible-headings/${l}.json`, "utf8")) as Headings;
  const ar = load("ar");
  const en = load("en");
  test("Hebrews has the titles of the printed Bibles", () => {
    expect(chapterHeadings(ar, "hb", 3)).toEqual(new Map([[1, "راحة لشعب الله"], [14, "يسوع المسيح رئيس الكهنة الأعظم"]]));
    expect(chapterHeadings(en, "hb", 3).get(1)).toBe("The Sabbath Rest");
    expect(chapterHeadings(null, "hb", 3).size).toBe(0);
  });
  test("every title stands before a verse that exists, in the site's own Bibles", () => {
    for (const [file, all] of [["bible_fixed", ar], ["english_bible", en]] as const) {
      const raw = JSON.parse(fs.readFileSync(`public/bible-json/${file}.json`, "utf8").replace(/^\uFEFF/, "")) as { books?: unknown };
      const books = new Map((Array.isArray(raw) ? raw : (raw.books as unknown[])).map((b) => [(b as { abbrev: string }).abbrev, (b as { chapters: unknown[][] }).chapters]));
      const wrong = Object.entries(all).flatMap(([b, t]) => Object.keys(t).filter((at) => !books.get(b)?.[Number(at.split(":")[0]) - 1]?.[Number(at.split(":")[1]) - 1]).map((at) => `${b} ${at}`));
      expect(wrong).toEqual([]);
    }
  });
  test("titles are found by their words", () => {
    expect(searchHeadings(ar, (t) => t.includes("راحة لشعب"))).toEqual([{ book: "hb", chapter: 3, verse: 1, title: "راحة لشعب الله" }]);
    expect(searchHeadings(en, (t) => /shepherd/i.test(t), (b) => b === "jn").length).toBeGreaterThan(0);
  });
});

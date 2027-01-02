import { ART_GROUPS, ART_NAMES, artColours, artOf } from "@/lib/studio/art";
// The picture studio: what can be chosen, what is accepted from storage, and the sayings of the Fathers behind it.
import { readFileSync } from "node:fs";
import { contrast, CUSTOM, DEFAULT_DESIGN, exportScale, hardToRead, lookOf, MAX_PIXELS, PALETTES, safeDesign, SIZES, sizeOf, TEMPLATE_NAMES, TEMPLATES } from "@/lib/studio/design";
import { findQuotes, pickQuote, quoteTurn, type FathersQuote } from "@/lib/fathers-quotes";
import { fitTexts } from "@/lib/verse-card";

const messages = (l: string) => JSON.parse(readFileSync(`messages/${l}.json`, "utf8")).Studio;
const quotes: FathersQuote[] = JSON.parse(readFileSync("public/data/fathers-quotes.json", "utf8")).quotes;

describe("design", () => {
  it("has at least 12 templates, each readable and named in every language", () => {
    expect(TEMPLATE_NAMES.length).toBeGreaterThanOrEqual(12);
    for (const name of TEMPLATE_NAMES) {
      const { from, to, ink } = TEMPLATES[name];
      expect([name, Math.min(contrast(ink, from), contrast(ink, to)) >= 4.5]).toEqual([name, true]);
      for (const l of ["ar", "en", "cop"]) expect(messages(l).templates[name]).toBeTruthy();
    }
    for (const [from, to, ink] of PALETTES) expect(Math.min(contrast(ink, from), contrast(ink, to))).toBeGreaterThanOrEqual(4.5);
  });

  it("the five sizes are exact; a custom one stays inside what a browser can draw", () => {
    expect(SIZES).toEqual({ story: [1080, 1920], square: [1080, 1080], portrait: [1080, 1350], wide: [1920, 1080], compact: [1200, 900] });
    expect(sizeOf(safeDesign({ size: "custom", width: 99999, height: 1 }))).toEqual([CUSTOM.max, CUSTOM.min]);
    expect(exportScale(1080, 1920, 2)).toBe(2);
    expect(4096 * 4096 * exportScale(4096, 4096, 3) ** 2).toBeLessThanOrEqual(MAX_PIXELS + 1);
  });

  it("shows the logo at the top left unless it is switched off, and refuses anything strange from storage", () => {
    expect(DEFAULT_DESIGN).toMatchObject({ logo: true, corner: "top-left" });
    for (const raw of [null, undefined, 5, "x", [], {}]) expect(safeDesign(raw)).toEqual(DEFAULT_DESIGN);
    expect(safeDesign({ logo: false }).logo).toBe(false);
    expect(safeDesign({ template: "constructor", from: "red;}", scale: Infinity, leading: 99, corner: "middle", font: "Comic", logoOpacity: 0 })).toEqual({ ...DEFAULT_DESIGN, leading: 1.5, logoOpacity: 0.3 });
    expect(safeDesign({ ...DEFAULT_DESIGN, from: "#ABCDEF" }).from).toBe("#abcdef");
  });

  it("the user's colours win over the template's, and hide its painting", () => {
    expect(lookOf(DEFAULT_DESIGN)).toMatchObject({ from: TEMPLATES.manuscript.from, ownGround: false });
    const mine = { ...DEFAULT_DESIGN, from: "#102030", ink: "#ffffff" };
    expect(lookOf(mine)).toMatchObject({ from: "#102030", to: "#102030", ink: "#ffffff", ownGround: true });
    expect(hardToRead(mine)).toBe(false);
    expect(hardToRead({ ...mine, ink: "#203040" })).toBe(true);
  });
});

it("the text size slider makes the letters larger or smaller, never past the edge", () => {
  const measure = (s: string, _l: string, size: number) => s.length * size * 0.45;
  const fit = (scale: number, text = "الله محبة") => fitTexts([{ lang: "ar", text, ref: "" }], 840, 700, measure, { scale })![0];
  expect(fit(1.5).size).toBeGreaterThan(fit(1).size);
  expect(fit(0.6).size).toBeLessThan(fit(1).size);
  const long = fit(1.6, "كلمة ".repeat(60).trim());
  expect(long.height).toBeLessThanOrEqual(700);
});

describe("sacred drawings", () => {
  it("has the emblems of every group, each with a name in every language and paths that can be read", () => {
    expect(ART_NAMES.length).toBeGreaterThanOrEqual(30);
    for (const group of ART_GROUPS) expect(ART_NAMES.filter((n) => artOf(n).group === group).length).toBeGreaterThanOrEqual(3);
    for (const name of ART_NAMES) {
      for (const l of ["ar", "en", "cop"]) expect([name, typeof messages(l).art[name]]).toEqual([name, "string"]);
      for (const s of artOf(name).shapes) {
        expect([name, /^M[\dMLHVCSQTAZhvlacqsmtz .,-]+$/.test(s.d)]).toEqual([name, true]); // no NaN, no undefined
      }
    }
  });
  it("can be recoloured, and a saved design with a drawing comes back whole", () => {
    expect(artColours("cross", "mono", "#102030")[0]).toBe("#102030");
    expect(artColours("cross", "gold", "#102030")).not.toEqual(artColours("cross", "ivory", "#102030"));
    const d = { ...DEFAULT_DESIGN, art: "lamb" as const, artPlace: "free" as const, artX: 0.3, artY: 0.7, artSize: 2, artColour: "gold" as const };
    expect(safeDesign(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(safeDesign({ art: "dragon", artX: 9, artSize: -1, artPlace: "moon" })).toMatchObject({ art: null, artX: 1, artSize: 0.4, artPlace: "above" });
  });
});

describe("sayings of the Fathers", () => {
  it("the file has whole sayings with their authors, none twice", () => {
    expect(quotes.length).toBeGreaterThan(200);
    expect(new Set(quotes.map((q) => q.quote)).size).toBe(quotes.length);
    expect(new Set(quotes.map((q) => q.id)).size).toBe(quotes.length);
    expect(quotes.every((q) => q.quote.length > 5 && q.author.length > 2)).toBe(true);
  });

  it("gives every saying once before any comes back, two a day, turning at 17:00 in Cairo", () => {
    const turns = new Set(quotes.map((_, i) => pickQuote(quotes, 40_000 + i)!.id));
    expect(turns.size).toBe(quotes.length);
    const at = (iso: string) => quoteTurn(new Date(iso));
    expect(at("2027-01-10T14:59:00Z")).toBe(at("2027-01-10T05:00:00Z"));
    expect(at("2027-01-10T15:00:00Z")).toBe(at("2027-01-10T14:00:00Z") + 1);
    expect(at("2027-01-10T22:00:00Z")).toBe(at("2027-01-10T15:00:00Z") + 1); // midnight in Cairo
    expect(pickQuote([], 3)).toBeNull();
  });

  it("is searched without regard to marks and forms of the letters", () => {
    const pool = [{ id: 1, quote: "الصَّلاة مِفتاح السماء", author: "القديس أفرام" }, { id: 2, quote: "المحبة", author: "مار إسحق" }];
    expect(findQuotes(pool, "الصلاه").map((q) => q.id)).toEqual([1]);
    expect(findQuotes(pool, "اسحق").map((q) => q.id)).toEqual([2]);
    expect(findQuotes(pool, "", "القديس أفرام").map((q) => q.id)).toEqual([1]);
  });
});

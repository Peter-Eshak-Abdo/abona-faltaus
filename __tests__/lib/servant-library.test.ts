import fs from "node:fs";
import path from "node:path";
import { AGES, findResources, RESOURCES, stageOf, TOPICS, topicsIn, verseOf } from "@/lib/servant-library";
import { buildPrompts, offlinePlan, readPlan, SIZES, SIZE_WORDS, STYLES } from "@/lib/servant-prompts";

const json = (f: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), f), "utf8"));

describe("the servants' library", () => {
  it("every source has an https address, an age and a topic that exists, and is there once", () => {
    const ids = new Set(TOPICS.map((t) => t.id));
    for (const r of RESOURCES) {
      expect([r.id, new URL(r.url).protocol]).toEqual([r.id, "https:"]);
      expect(r.ages.length).toBeGreaterThan(0);
      expect(r.topics.length).toBeGreaterThan(0);
      expect(r.topics.filter((t) => !ids.has(t))).toEqual([]);
    }
    expect(new Set(RESOURCES.map((r) => r.id)).size).toBe(RESOURCES.length);
    expect(new Set(RESOURCES.map((r) => r.url)).size).toBe(RESOURCES.length);
  });
  it("every silent film has its length, and questions for each stage in both languages", () => {
    const films = RESOURCES.filter((r) => r.kind === "silent");
    expect(films.length).toBeGreaterThanOrEqual(15);
    for (const f of films) {
      expect(f.minutes).toBeGreaterThan(0);
      for (const s of ["kids", "teens", "adults"] as const) expect([f.id, s, f.ask?.[s].filter((x) => x.ar && x.en).length]).toEqual([f.id, s, 2]);
    }
  });
  it("each age has pictures, teaching and a film, and each topic has at least three sources", () => {
    for (const age of AGES) for (const kind of ["pictures", "talks", "silent"] as const) expect([age, kind, findResources({ age, kind }).length > 0]).toEqual([age, kind, true]);
    for (const t of TOPICS) expect([t.id, findResources({ query: t.name.ar }).length >= 3]).toEqual([t.id, true]);
  });
  it("finds the topic in the words of a servant, with or without ال and hamza", () => {
    const first = (s: string) => topicsIn(s)[0]?.id;
    expect(first("التوبة")).toBe("repentance");
    expect(first("درس عن الابن الضال")).toBe("repentance");
    expect(first("داود وجليات")).toBe("courage");
    expect(first("تنمر")).toBe("acceptance");
    expect(first("الشهدا")).toBe("martyrs");
    expect(first("قيامه")).toBe("resurrection");
    expect(first("Easter")).toBe("resurrection");
    expect(first("xyz")).toBeUndefined();
    expect(topicsIn("")).toEqual([]);
  });
  it("puts what is about the topic first, and the whole libraries after it", () => {
    const found = findResources({ query: "الميلاد", age: "primary" });
    expect(found[0]!.topics).toContain("nativity");
    expect(found[0]!.church).toBe(true);
    expect(found.findIndex((r) => r.id === "ssc")).toBeGreaterThan(2);
    expect(findResources({ query: "كوجي" })[0]!.id).toBe("koogi");
    expect(findResources({ query: "qqqq" })).toEqual([]);
  });
  it("quotes the site's own Bibles, letter for letter", () => {
    const [ar, en] = ["bible_fixed", "english_bible"].map((f) => json(`public/bible-json/${f}.json`));
    for (const t of TOPICS) {
      const [, book, c, v] = /^(\S+) (\d+):(\d+)$/.exec(t.verse)!;
      const at = (b: { abbrev: string; chapters: (string | { text_vocalized: string })[][] }[]) => b.find((x) => x.abbrev === book)!.chapters[+c! - 1]![+v! - 1]!;
      expect(verseOf(t).ar).toBe((at(ar) as { text_vocalized: string }).text_vocalized.trim());
      expect(verseOf(t).en).toBe((at(Array.isArray(en) ? en : en.books) as string).trim());
    }
  });
});

describe("the ten prompts", () => {
  const nativity = TOPICS[0]!;
  it("are one of each style, name the age, the group and the size, and keep to the tradition", () => {
    for (const size of SIZES) {
      const list = buildPrompts({ topic: nativity, age: "prep", gender: "girls", size });
      expect(list.map((p) => p.style)).toEqual([...STYLES]);
      for (const p of list) {
        expect(p.en).toContain(SIZE_WORDS[size]);
        expect(p.en).toContain("aged 12 to 14");
        expect(p.en).toContain("girls or women");
        expect(p.en).toMatch(/Coptic Orthodox tradition.*modest clothing/);
        expect(p.ar).toContain("الميلاد");
      }
      expect(new Set(list.map((p) => p.en)).size).toBe(10);
    }
  });
  it("take the shape that suits the style when none is chosen", () => {
    const by = Object.fromEntries(buildPrompts({ topic: nativity, age: "primary", gender: "both" }).map((p) => [p.style, p.size]));
    expect(by).toMatchObject({ coloring: "A4", flat: "16:9", poster: "9:16", icon: "1:1" });
  });
  it("carry a topic that is not in the list as quoted words, without quotes or tags of its own", () => {
    const list = buildPrompts({ topic: null, text: 'بيت "صيدا" <b>\n{x}', age: "angels", gender: "both" });
    for (const p of list) expect(p.en).toContain("بيت صيدا b x");
    expect(list[0]!.en).not.toMatch(/[<>{}]/);
  });
});

describe("the plan", () => {
  it("is always there without a model, and quotes only a reference of the topic", () => {
    for (const age of AGES) {
      const plan = offlinePlan("التوبة", TOPICS.find((t) => t.id === "repentance")!, age);
      expect(readPlan(plan)).toEqual(plan);
      expect(plan.steps.join(" ")).toContain("لوقا 15: 20");
    }
    expect(offlinePlan("موضوع جديد", null, "prep").idea).toContain("موضوع جديد");
    expect(stageOf("elders")).toBe("adults");
    // Questions about a film come only together with its name.
    const film = RESOURCES.find((r) => r.id === "present")!;
    const shown = offlinePlan("التنمر", TOPICS.find((t) => t.id === "acceptance")!, "prep", film);
    expect(shown.steps[0]).toContain(film.title.ar);
    expect(shown.questions).toEqual(film.ask!.teens.map((x) => x.ar));
  });
  it("from the model is taken only when it has the right shape", () => {
    expect(readPlan(null)).toBeNull();
    expect(readPlan({ idea: "x", steps: ["a"], questions: ["q"] })).toBeNull();
    expect(readPlan({ idea: "x", steps: ["a", 5, "b"], questions: ["q"], extra: 1 })).toEqual({ idea: "x", steps: ["a", "b"], questions: ["q"], activity: "" });
  });
});

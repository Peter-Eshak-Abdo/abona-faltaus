import fs from "node:fs";
import { AGPEYA_HOURS, type AgpeyaHourText, type AgpeyaSections, partOf } from "@/lib/agpeya-data";
import { HOURS, prayerAt } from "@/lib/agpeya-hours";
import { copticToArabic } from "@/lib/coptic-arabic";

test("each hour of the clock has its prayer; before six it is still Midnight", () => {
  const at = Object.fromEntries([0, 5, 6, 8, 9, 12, 15, 17, 18, 20, 21, 23].map((h) => [h, prayerAt(h)]));
  expect(at).toEqual({ 0: "midnight", 5: "midnight", 6: "baker", 8: "baker", 9: "third", 12: "sixth", 15: "ninth", 17: "sunset", 18: "sleep", 20: "sleep", 21: "midnight", 23: "midnight" });
});

test("the home page and the Agpeya open the same hour, and the book has it", () => {
  const ids = new Set(AGPEYA_HOURS.map((h) => h.id));
  expect(HOURS.filter((h) => !ids.has(h.id))).toEqual([]);
  for (const file of ["components/home/Widgets.tsx", "components/agpeya/AgpeyaReader.tsx"]) expect(fs.readFileSync(file, "utf8")).toContain('from "@/lib/agpeya-hours"');
});

const text = (name: string) => JSON.parse(fs.readFileSync(`public/data/agpeya/${name}.json`, "utf8"));
const common = text("common").sections as AgpeyaSections;
const books = AGPEYA_HOURS.map(({ id }) => {
  const own = text(id) as AgpeyaHourText;
  return { ...own, sections: { ...common, ...own.sections }, ids: own.groups.flatMap((g) => g.ids) };
});

test("every hour has the prayers the page shows before the visitor's clock is known", () => {
  for (const b of books) expect([b.id, ["thanksgiving-prayer", "psalm-50"].every((id) => b.ids.includes(id))]).toEqual([b.id, true]);
});

describe("the text of the Agpeya", () => {
  test.each(books.map((b) => [b.id, b] as const))("%s: every part is there, in Arabic and in English", (_, b) => {
    for (const id of b.ids) {
      const s = b.sections[id];
      expect([id, Boolean(s?.title.ar && s.title.en && s.rows.length)]).toEqual([id, true]);
      for (const r of s.rows) expect([id, r.ar?.trim().length, r.en?.trim().length]).toEqual([id, expect.any(Number), expect.any(Number)]);
      expect(s.rows.some((r) => !r.ar?.trim() || !r.en?.trim())).toBe(false);
    }
    const parts = new Set(b.ids.map((id) => partOf(b.sections[id])));
    expect([...parts].sort()).toEqual(["conclusion", "gospel", "intro", "litanies", "psalms"]);
  });

  test("the psalms of each hour are those of the book", () => {
    const psalms = Object.fromEntries(books.map((b) => [b.id, b.ids.map((id) => b.sections[id].psalm).filter((n) => n && n !== 50)]));
    expect(psalms.baker).toEqual([1, 2, 3, 4, 5, 6, 8, 11, 12, 14, 15, 18, 24, 26, 62, 66, 69, 112, 142]);
    expect(psalms.third).toEqual([19, 22, 23, 25, 28, 29, 33, 40, 42, 44, 45, 46]);
    expect(psalms.sixth).toEqual([53, 56, 60, 62, 66, 69, 83, 84, 85, 86, 90, 92]);
    expect(psalms.ninth).toEqual([95, 96, 97, 98, 99, 100, 109, 110, 111, 112, 114, 115]);
    expect(psalms.sunset).toEqual([116, 117, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128]);
    expect(psalms.sleep).toEqual([129, 130, 131, 132, 133, 136, 137, 140, 141, 145, 146, 147]);
    expect(psalms.veil).toHaveLength(29);
    expect(psalms.midnight).toHaveLength(9 + 10 + 12);
  });

  test("midnight has its three watches, each with its gospel and litanies", () => {
    const watches = books.find((b) => b.id === "midnight")?.groups.filter((g) => g.title) ?? [];
    expect(watches).toHaveLength(3);
    for (const [i, w] of watches.entries()) expect(w.ids).toEqual(expect.arrayContaining([`midnight-${i + 1}-gospel`, `midnight-${i + 1}-litany`]));
  });

  test("the Coptic is Unicode Coptic only, and what is missing is listed", () => {
    const gaps = new Set<string>();
    for (const s of books.flatMap((b) => b.ids.map((id) => b.sections[id]))) {
      s.rows.forEach((r, i) => {
        if (!r.cop) return void (s.kind !== "gospel" && gaps.add(s.rows.some((x) => x.cop) ? `${s.id}#${i + 1}` : s.id));
        expect([s.id, i, /^[\u2C80-\u2CFF\u03E2-\u03EF\u0300\u0305\s.:,;·’'()<>\d?!-]+$/.test(r.cop)]).toEqual([s.id, i, true]);
      });
    }
    expect([...gaps].sort()).toEqual([...text("sources").missingCoptic].sort());
  });

  test("psalms take the right chapter of the Coptic Bible, which counts like the Hebrew", () => {
    const first = (id: string) => common[id]?.rows[0].cop ?? books.map((b) => b.sections[id]?.rows[0].cop).find(Boolean);
    const bare = (t?: string | null) => (t ?? "").replace(/[\u0300\u0305]/g, "").toLowerCase();
    expect(bare(first("midnight-1-psalm-118"))).toContain("ⲱⲟⲩⲛⲓⲁⲧⲟⲩ"); // Blessed are the undefiled
    expect(bare(first("prime-psalm-66"))).toContain("ϣⲉⲛϩⲏⲧ"); // God be merciful unto us
  });
});

test("Coptic in Arabic letters follows the church's pronunciation", () => {
  expect(copticToArabic("Ⲕⲩⲣⲓⲉ ⲉ̀ⲗⲉⲏ̀ⲥⲟⲛ")).toBe("كيريي إلييسون");
  expect(copticToArabic("ϣⲁ ⲉ̀ⲛⲉϩ. Ⲁ̀ⲙⲏⲛ")).toBe("شا إنيه. أمين");
  expect(copticToArabic("Ⲡⲭ̅ⲥ̅ Ⲓⲏ̅ⲥ̅")).toBe("بيإخرستوس إيسوس");
  expect(copticToArabic("ⲉ̅ⲑ̅ⲩ̅")).toBe("إثؤواب");
});

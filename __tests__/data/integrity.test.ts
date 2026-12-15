// Integrity of the bundled datasets: Bible (Arabic + Coptic), Katameros, Synaxarium, and the Coptic calendar
// mapping they are looked up by.
import fs from "fs";
import path from "path";
import yaml from "js-yaml";
import { copticToJDN, gregorianToJDN, jdnToCoptic } from "@/lib/coptic-date";
import { copticEasterJDN } from "@/lib/coptic-liturgical-engine";
import { resolveAnnualReadingStem } from "@/lib/katameros-files";

const ROOT = process.cwd();
const readJson = <T>(...p: string[]): T => JSON.parse(fs.readFileSync(path.join(ROOT, ...p), "utf8")) as T;
const MOJIBAKE = /�|Ã.|Ø[§¨ª«]|Ù[„…†‡ˆ‰]/;

describe("Arabic Bible (public/bible-json/bible_fixed.json)", () => {
  type Verse = { verse: number; text: string; text_vocalized?: string };
  const books = readJson<Array<{ abbrev: string; chapters: Verse[][] }>>("public", "bible-json", "bible_fixed.json");

  it("has 67 books (66 canonical + 2 Maccabees), each chapter numbered 1..n without gaps or duplicates", () => {
    expect(books).toHaveLength(67);
    const problems: string[] = [];
    for (const b of books)
      b.chapters.forEach((ch, ci) =>
        ch.forEach((v, i) => {
          if (v.verse !== i + 1) problems.push(`${b.abbrev} ${ci + 1}: verse ${v.verse} at position ${i + 1}`);
        }),
      );
    expect(problems).toEqual([]);
  });

  it("has no empty, garbled or repeated verses", () => {
    const problems: string[] = [];
    for (const b of books)
      b.chapters.forEach((ch, ci) =>
        ch.forEach((v, i) => {
          const at = `${b.abbrev} ${ci + 1}:${v.verse}`;
          const t = (v.text || "").trim();
          if (!t) problems.push(`${at} empty`);
          if (MOJIBAKE.test(t) || MOJIBAKE.test(v.text_vocalized || "")) problems.push(`${at} mojibake`);
          if (i > 0 && t === (ch[i - 1].text || "").trim()) problems.push(`${at} repeats the previous verse`);
        }),
      );
    expect(problems).toEqual([]);
  });
});

describe("Coptic Bible (public/bible-json/coptic_bible.json)", () => {
  type Part = Record<string, Record<string, Record<string, { coptic?: string }>>>;
  const bible = readJson<Record<string, Part>>("public", "bible-json", "coptic_bible.json");
  const verses: Array<[string, string]> = [];
  for (const part of ["old_testament", "new_testament", "old_testament_sahidic_supplements"])
    for (const [book, chapters] of Object.entries(bible[part]))
      for (const [c, vs] of Object.entries(chapters)) for (const [n, v] of Object.entries(vs)) verses.push([`${book} ${c}:${n}`, (v.coptic || "").trim()]);

  it("is Unicode Coptic with no editorial or encoding artifacts", () => {
    expect(verses.length).toBeGreaterThan(27000);
    const bad = verses.filter(([, t]) => !t || /[A-Za-z]{2,}|&[a-z]+;|_warn/.test(t)).map(([at, t]) => `${at}: ${t.slice(0, 40)}`);
    expect(bad).toEqual([]);
  });

  it("keeps the 154 verses absent from the manuscripts as lacuna placeholders (no new ones)", () => {
    // "[...]" / "..." (e.g. Jeremiah 10:6-10, absent from the Septuagint too) are shown as an explicit note by
    // lib/bible-utils (COPTIC_LACUNA_NOTE). A higher count means text was lost in a data update.
    const lacunae = verses.filter(([, t]) => /^\[?\s*(?:\.\.\.|…)\s*\]?$/.test(t));
    expect(lacunae.length).toBeLessThanOrEqual(154);
  });
});

describe("Katameros (data/coptish-datastore/output/readings/annual)", () => {
  const DIR = path.join(ROOT, "data", "coptish-datastore", "output", "readings", "annual");
  const stems = fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -5))
    .sort();
  const load = (stem: string) => JSON.parse(fs.readFileSync(path.join(DIR, `${stem}.json`), "utf8")) as Record<string, Array<{ title?: { english?: string } }>>;
  const gospel = (stem: string | null) => (stem ? load(stem)["liturgy-gospel"]?.[0]?.title?.english : undefined);
  const easterOffset = (stem: string) => {
    const [y, m, d] = stem.split("-").map(Number);
    return gregorianToJDN(y, m, d) - copticEasterJDN(y);
  };
  const LITURGY = ["matins-psalm", "matins-gospel", "pauline-epistle", "catholic-epistle", "acts-of-the-apostles", "liturgy-psalm", "liturgy-gospel"];

  it("covers every day from Dec 2023 to Dec 2025", () => {
    expect(stems[0]).toBe("2023-12-01");
    expect(stems.at(-1)).toBe("2025-12-31");
    expect(stems).toHaveLength(762);
  });

  it("has the Liturgy readings every day except Holy Week, and Vespers except on Lent and Jonah weekdays", () => {
    const problems: string[] = [];
    for (const stem of stems) {
      const day = load(stem);
      const offset = easterOffset(stem);
      const holyWeek = offset >= -6 && offset <= -1; // Pascha: readings are in the Holy Week book
      const fastWeekday = (offset >= -69 && offset <= -65) || (offset >= -55 && offset <= -7);
      const missing = LITURGY.filter((k) => !day[k]?.length || !day[k].every((r) => r.title?.english));
      if (missing.length && !holyWeek) problems.push(`${stem}: ${missing.join(", ")}`);
      if (!day["vespers-gospel"]?.length && !holyWeek && !fastWeekday) problems.push(`${stem}: vespers`);
    }
    expect(problems).toEqual([]);
  });

  it("uses the file of the same date when there is one", () => {
    expect(resolveAnnualReadingStem(2024, 5, 5, stems)).toBe("2024-05-05");
  });

  it("finds the liturgically equivalent day in other years", () => {
    // Nativity, 7 Jan 2026 (29 Kiahk).
    expect(gospel(resolveAnnualReadingStem(2026, 1, 7, stems))).toBe("Matthew 2:1-12");
    // Palm Sunday 2026 (5 Apr) = Palm Sunday 2024 (28 Apr) / 2025 (13 Apr).
    const palm = resolveAnnualReadingStem(2026, 4, 5, stems);
    expect(["2024-04-28", "2025-04-13"]).toContain(palm);
    // A Sunday maps to a Sunday of the same Coptic month and week; a weekday to the same Coptic day.
    const sunday = resolveAnnualReadingStem(2026, 12, 13, stems)!; // 4 Kiahk 1743, 1st Sunday
    expect(new Date(`${sunday}T00:00:00Z`).getUTCDay()).toBe(0);
    const weekday = resolveAnnualReadingStem(2026, 12, 12, stems)!; // Saturday 3 Kiahk
    const [y, m, d] = weekday.split("-").map(Number);
    expect(jdnToCoptic(gregorianToJDN(y, m, d))).toMatchObject({ month: 4, day: 3 });
  });

  it("resolves every day of 2026 and 2027", () => {
    const missing: string[] = [];
    for (let jdn = gregorianToJDN(2026, 1, 1); jdn <= gregorianToJDN(2027, 12, 31); jdn++) {
      const date = new Date(Date.UTC(2000, 0, 1) + (jdn - gregorianToJDN(2000, 1, 1)) * 86400000);
      if (!resolveAnnualReadingStem(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), stems)) missing.push(date.toISOString().slice(0, 10));
    }
    expect(missing).toEqual([]);
  });
});

describe("Synaxarium", () => {
  const SLUGS = ["tout", "baba", "hator", "kiahk", "toba", "amshir", "baramhat", "baramouda", "bashans", "paona", "epep", "mesra", "nasie"];

  it("has one day file for each of the 366 days, Nasie 1-6 included", () => {
    const dir = path.join(ROOT, "data", "coptish-datastore", "data", "readings", "synaxarium");
    const files = new Set(fs.readdirSync(dir).filter((f) => f.endsWith(".yml")));
    const expected = SLUGS.flatMap((s, i) => Array.from({ length: i === 12 ? 6 : 30 }, (_, d) => `${s}-${d + 1}.yml`));
    expect(expected.filter((f) => !files.has(f))).toEqual([]);
    expect(files.size).toBe(366);
    const empty = expected.filter((f) => {
      const doc = yaml.load(fs.readFileSync(path.join(dir, f), "utf8")) as { commemorations?: Array<{ text?: { arabic?: string; english?: string } }> };
      return !doc?.commemorations?.some((c) => (c.text?.arabic || c.text?.english || "").trim());
    });
    expect(empty).toEqual([]);
  });

  it("Deir El-Surian edition: every day present, every story has a title and text, ids unique", () => {
    const list = readJson<Array<{ id: string; month: number; day: number; titleAr: string; textAr: string }>>("data", "synaxarium", "synaxarium_deir_elsurian.json");
    expect(new Set(list.map((s) => `${s.month}-${s.day}`)).size).toBe(366);
    expect(new Set(list.map((s) => s.id)).size).toBe(list.length);
    expect(list.filter((s) => !s.titleAr.trim() || !s.textAr.trim()).map((s) => s.id)).toEqual([]);
    expect(list.filter((s) => MOJIBAKE.test(s.textAr)).map((s) => s.id)).toEqual([]);
  });
});

describe("Coptic <-> Gregorian calendar", () => {
  it("round-trips every day from 2020 to 2031", () => {
    const wrong: number[] = [];
    for (let jdn = gregorianToJDN(2020, 1, 1); jdn <= gregorianToJDN(2031, 12, 31); jdn++) {
      const c = jdnToCoptic(jdn);
      if (copticToJDN(c.year, c.month, c.day) !== jdn || c.day < 1 || c.day > (c.month === 13 ? 6 : 30)) wrong.push(jdn);
    }
    expect(wrong).toEqual([]);
  });

  it("puts Nayrouz on 11 September, or 12 September before a Gregorian leap year, with 6 days of Nasie then", () => {
    expect(jdnToCoptic(gregorianToJDN(2025, 9, 11))).toEqual({ year: 1742, month: 1, day: 1 });
    expect(jdnToCoptic(gregorianToJDN(2026, 9, 11))).toEqual({ year: 1743, month: 1, day: 1 });
    expect(jdnToCoptic(gregorianToJDN(2027, 9, 11))).toEqual({ year: 1743, month: 13, day: 6 });
    expect(jdnToCoptic(gregorianToJDN(2027, 9, 12))).toEqual({ year: 1744, month: 1, day: 1 });
    expect(jdnToCoptic(gregorianToJDN(2026, 12, 12))).toEqual({ year: 1743, month: 4, day: 3 });
    // 29 Kiahk is 7 January, and 8 January after a Coptic leap year.
    expect(jdnToCoptic(gregorianToJDN(2026, 1, 7))).toMatchObject({ month: 4, day: 29 });
    expect(jdnToCoptic(gregorianToJDN(2028, 1, 8))).toMatchObject({ month: 4, day: 29 });
  });
});

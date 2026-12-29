// The rules that choose the day's readings, checked against printed calendars, and the text put together from them.
import fs from "node:fs";
import path from "node:path";
import { gregorianToJDN } from "@/lib/coptic-date";
import { katamerosKey, resolveKatameros, type KatamerosDay } from "@/lib/katameros/lectionary";
import { bibles, katamerosTable } from "@/lib/katameros/server";
import { booksOf, dayTexts, parseReading, readingText, referenceLabel, SLOTS } from "@/lib/katameros/text";

const parts = (iso: string) => iso.split("-").map(Number) as [number, number, number];
const key = (iso: string) => {
  const k = katamerosKey(...parts(iso));
  return `${k.table} ${k.key}`;
};
const day = (iso: string) => resolveKatameros(katamerosTable(), ...parts(iso));
const refs = (d: KatamerosDay) => [...Object.values(d.refs ?? {}).flat(), ...(d.pascha ?? []).flatMap((h) => [...h.ot, ...h.nt, ...h.ps, ...h.go])] as string[];
function* days(from: string, to: string) {
  const [y, m, d] = parts(from);
  const n = gregorianToJDN(...parts(to)) - gregorianToJDN(y, m, d);
  for (let i = 0; i <= n; i++) yield new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10);
}

describe("which readings", () => {
  it.each([
    ["2026-01-07", "feast nativity"],
    ["2024-01-07", "feast nativity"], // 28 Kiahk: the year before is a Coptic leap year
    ["2026-01-19", "annual 5-11"], // Theophany
    ["2026-09-11", "annual 1-1"], // Nayrouz
    ["2027-09-12", "annual 1-1"], // Nayrouz after a leap year
    ["2026-04-12", "feast easter"],
    ["2026-04-05", "feast palm_sunday"],
    ["2026-04-09", "pascha thursday"],
    ["2026-04-11", "feast joyous_saturday"],
    ["2026-05-21", "pentecost 6-4"], // Ascension
    ["2026-05-31", "pentecost 7-0"], // Pentecost
    ["2026-02-02", "feast nineveh_1"],
    ["2026-02-05", "feast jonah_passover"],
    ["2026-02-16", "lent 1-1"], // first day of the Great Fast
    ["2026-04-03", "lent 7-5"],
    ["2026-04-04", "feast lazarus_saturday"],
  ])("%s -> %s", (iso, expected) => expect(key(iso)).toBe(expected));

  it.each([
    ["2018-08-19", "annual 12-13"], // Transfiguration on a Sunday
    ["2018-01-14", "annual 5-6"], // Circumcision on a Sunday
    ["2020-09-27", "feast cross_1"],
    ["2020-11-08", "feast annunciation"], // 29 Baba on a Sunday
    ["2021-08-22", "sunday 12-3"], // the Assumption does not displace the Sunday
    ["2024-03-19", "feast cross_1"], // 10 Baramhat inside the Great Fast
    ["2024-01-21", "sunday 5-2"],
  ])("a feast and a Sunday or a season on the same day: %s -> %s", (iso, expected) => expect(key(iso)).toBe(expected));

  it("reads the four Sundays of Kiahk before the Nativity, the first in Hator when Kiahk has only three", () => {
    expect(["2023-12-10", "2023-12-17", "2023-12-24", "2023-12-31"].map(key)).toEqual(["sunday 4-1", "sunday 4-2", "sunday 4-3", "sunday 4-4"]);
    for (let y = 2023; y < 2050; y++) {
      const read = [...days(`${y}-11-25`, `${y + 1}-01-08`)].map(key).filter((k) => k.startsWith("sunday 4-"));
      expect(read).toEqual(["sunday 4-1", "sunday 4-2", "sunday 4-3", "sunday 4-4"]);
    }
  });

  it("finds complete readings for every day of 2020-2060", () => {
    const missing: string[] = [];
    for (const iso of days("2020-01-01", "2060-12-31")) {
      const d = day(iso);
      if (!d || !(d.pascha || d.refs?.l.every(Boolean))) missing.push(iso);
    }
    expect(missing).toEqual([]);
  });

  it("agrees with the Coptish datastore on every Liturgy Gospel but these", () => {
    // Settled by St-Takla's Katameros or suscopts.org against the datastore, or a slip in it ("Matthew 9:33" for Mark);
    // see docs/KATAMEROS.md. A new name here means the table or the rules changed.
    const known = ["annual 11-14", "annual 11-7", "annual 11-8", "annual 12-19", "annual 12-5", "annual 13-3", "annual 2-6", "annual 3-11", "annual 6-2", "annual 6-7", "feast jonah_passover", "feast nineveh_1", "lent 1-1", "lent 5-6", "sunday 5-2"];
    const dir = path.join(process.cwd(), "data", "coptish-datastore", "output", "readings", "annual");
    const different = new Set<string>();
    let compared = 0;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      const theirs = (JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as Record<string, { title?: { english?: string } }[]>)["liturgy-gospel"]?.[0]?.title?.english;
      const gospel = day(file.slice(0, 10))?.refs?.l[4];
      if (!theirs || !gospel) continue; // Holy Week
      compared++;
      const spelled = theirs.replace(/^(?:Mt|Matt\.)\s*/, "Matthew ").replace(/^Mark(?=\d)/, "Mark ");
      if (!spelled.startsWith(referenceLabel(gospel.split(/[-|+]/)[0], "en"))) different.add(key(file.slice(0, 10)));
    }
    expect(compared).toBe(750);
    expect([...different].sort()).toEqual(known);
  });
});

describe("the text", () => {
  it("reads references: ranges, to the end, lists, over a chapter", () => {
    expect(parseReading("45.3:1-4")).toEqual([{ book: "ro", chapter: 3, from: 1, to: 4 }]);
    expect(parseReading("19.72:10")).toEqual([{ book: "ps", chapter: 72, from: 10, to: 10 }]);
    expect(parseReading("40.26:17-end")[0].to).toBe(Infinity);
    expect(parseReading("19.144:5,7")[0].only).toEqual([5, 7]);
    expect(parseReading("44.4:36-6:2").map((p) => [p.chapter, p.from, p.to])).toEqual([[4, 36, Infinity], [5, 1, Infinity], [6, 1, 2]]);
    expect(() => parseReading("99.1:1")).toThrow();
    expect(() => parseReading("45.3")).toThrow();
  });

  it("names them in both languages", () => {
    expect(referenceLabel("45.3:1-31+45.4:1-3", "en")).toBe("Romans 3:1-31, 4:1-3");
    expect(referenceLabel("40.21:1-17|41.11:1-11", "en")).toBe("Matthew 21:1-17; Mark 11:1-11");
    expect(referenceLabel("44.15:36-16:5", "ar")).toBe("أعمال الرسل 15:36-16:5");
  });

  it("keeps the order of the psalm verses and shows a verse the Coptic joins to the next only once", () => {
    const psalm = (order: string) => [...readingText(`19.${order}`, bibles.ar).matchAll(/\((\d+)\)/g)].map((m) => Number(m[1]));
    expect(psalm("81:3,1,2")).toEqual([3, 1, 2]);
    const joined = () => [{ verse: 1, text: "a", last: 2 }, { verse: 3, text: "b" }];
    expect(readingText("19.1:1,2,3", joined)).toBe("a (1-2) b (3)");
    expect(readingText("19.1:2-3", joined)).toBe("a (1-2) b (3)");
  });

  it("every reference of the table exists, whole, in the Arabic and the English Bible", () => {
    const table = katamerosTable();
    const all = new Set(
      (["annual", "sunday", "lent", "pentecost", "feast"] as const)
        .flatMap((t) => Object.entries(table[t]).flatMap(([k, r]) => refs({ table: t, key: k, refs: r })))
        .concat(Object.values(table.pascha).flatMap((pascha) => refs({ table: "pascha", key: "", pascha })))
        .flatMap((r) => r.split("|")),
    );
    expect(all.size).toBeGreaterThan(1500);
    const bad: string[] = [];
    for (const ref of all) {
      for (const lang of ["ar", "en"] as const) {
        const read = new Set([...readingText(ref, bibles[lang]).matchAll(/\((\d+)\)/g)].map((m) => Number(m[1])));
        const asked = parseReading(ref).flatMap((p) => p.only ?? (p.to === Infinity ? [p.from] : [p.from, p.to]));
        if (!asked.every((n) => read.has(n))) bad.push(`${lang} ${ref}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("gives every service of an ordinary day in three languages", () => {
    const t = dayTexts(day("2026-12-28"), bibles);
    for (const slot of SLOTS) {
      expect(t.readings[slot]).toMatch(/[\u0600-\u06ff]/);
      expect(t.english_readings[slot]).toMatch(/[a-z]/);
      expect(t.coptic_readings[slot]).toMatch(/[\u2c80-\u2cff\u03e2-\u03ef]/);
      expect(t.refs[slot]?.en).toMatch(/\d+:\d+/);
    }
    expect(t.hours).toEqual([]);
  });

  it("gives Holy Week its hours, with the basin and the Liturgy of Covenant Thursday before the eleventh", () => {
    const thursday = dayTexts(day("2026-04-09"), bibles).hours;
    expect(thursday.map((h) => h.service ?? `${h.eve ? "eve " : ""}${h.hour}`)).toEqual(["1", "3", "6", "9", "basin", "liturgy", "11", "eve 1", "eve 3", "eve 6", "eve 9", "eve 11"]);
    expect(thursday[5].gospels[0].ref.en).toBe("Matthew 26:20-29");
    expect(dayTexts(day("2026-04-10"), bibles).hours[0].gospels).toHaveLength(4);
    const palm = dayTexts(day("2026-04-05"), bibles);
    expect(palm.readings.l_gospel.split("\n\n")).toHaveLength(4);
    expect(palm.hours.map((h) => h.hour)).toEqual([9, 11, 1, 3, 6, 9, 11]);
  });

  it("gives the prophecies of the Great Fast, the rest of Daniel included", () => {
    const friday = [...days("2026-02-16", "2026-04-03")].map((d) => dayTexts(day(d), bibles)).find((t) => t.prophecies.some((p) => p.ref.en.startsWith("Daniel 14")));
    expect(friday?.prophecies.every((p) => p.ar && p.en && p.cop)).toBe(true);
  });

  it("names every book a day needs, for the copy on the device", () => {
    const books = booksOf(day("2026-04-10")!);
    expect(books).toEqual(expect.arrayContaining(["mt", "mk", "lk", "jn", "ps", "is"]));
    expect(booksOf(day("2026-01-07")!)).toEqual(expect.arrayContaining(["hb", "2pe", "ac", "mt"]));
  });
});

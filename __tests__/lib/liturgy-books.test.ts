import fs from "node:fs";
import path from "node:path";
import { getLiturgicalDay, type LiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { composeMassBook, composeTasbehaBook, resolveLinks, sectionsOf, type Book, type Catalog, type Deck } from "@/lib/liturgies/books";

const DATA = path.join(process.cwd(), "public/liturgy-data");
const catalog = JSON.parse(fs.readFileSync(path.join(DATA, "catalog.json"), "utf8")) as Catalog;
const metaOf = new Map(catalog.decks.map((d) => [d.id, d]));
const cache = new Map<string, Deck>();
const deckOf = (id: string): Deck => {
  if (!cache.has(id)) cache.set(id, JSON.parse(fs.readFileSync(path.join(DATA, "decks", `${id}.json`), "utf8")) as Deck);
  return cache.get(id) as Deck;
};
const day = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return getLiturgicalDay(new Date(y, m - 1, d));
};
const mass = (iso: string) => composeMassBook(day(iso), catalog);
const praise = (iso: string) => composeTasbehaBook(day(iso), catalog);
const names = (b: Book) => b.parts.map((p) => metaOf.get(p.deckId)?.path.replace(/\.pptx?$/, "").trim() ?? "?");
const kinds = (b: Book) => b.parts.map((p) => p.kind);

/** Ten years of days, leap years included, each distinct kind once (the books depend on nothing else). */
const kindsOfDay = new Map<string, LiturgicalDay>();
for (const d = new Date(2024, 8, 11); d < new Date(2034, 8, 11); d.setDate(d.getDate() + 1)) {
  const l = getLiturgicalDay(new Date(d));
  const key = [l.id, l.occasion, l.weekday, l.annualVariant, l.agpeyaHours.length, l.coptic.month === 12 ? l.coptic.day : "", [1, 7, -9, -8].includes(l.daysFromEaster) ? l.daysFromEaster : "", l.daysFromEaster >= 0 && l.daysFromEaster <= 49].join("|");
  if (!kindsOfDay.has(key)) kindsOfDay.set(key, l);
}
const YEARS = [...kindsOfDay.values()];

describe("the Mass book follows the parish decks", () => {
  it("prays only hours that the day's own Mass deck links to", () => {
    const wrong = new Set<string>();
    for (const d of YEARS) {
      const book = composeMassBook(d, catalog);
      const liturgy = book.parts.find((p) => p.kind === "liturgy");
      if (!liturgy || d.occasion === "pascha") continue;
      const linked = deckOf(liturgy.deckId).links.map((l) => metaOf.get(l.deck)?.path ?? "").filter((p) => /صلوات الأجبية للقداس/.test(p));
      const prayed = book.parts.find((p) => p.kind === "agpeya");
      if (!prayed) {
        if (linked.length) wrong.add(`${d.id}: none prayed, the deck links ${linked.join(", ")}`);
        continue;
      }
      const deck = metaOf.get(prayed.deckId)?.path ?? "";
      // The deck of Pentecost is labelled "the Third hour" and links to the deck of both; the 24 Bashans one links to none.
      if (d.id !== "pentecost" && d.id !== "entry_egypt" && !linked.includes(deck)) wrong.add(`${d.id} (${d.date}): ${deck}`);
    }
    expect([...wrong]).toEqual([]);
  });

  it("gives the distribution the Mass deck links to", () => {
    const wrong = new Set<string>();
    for (const d of YEARS) {
      const book = composeMassBook(d, catalog);
      const liturgy = book.parts.find((p) => p.kind === "liturgy");
      if (!liturgy || d.occasion === "st_mary") continue;
      const linked = deckOf(liturgy.deckId).links.map((l) => metaOf.get(l.deck)?.path ?? "").filter((p) => /توزيع/.test(p));
      const given = metaOf.get(book.parts.find((p) => p.kind === "distribution")?.deckId ?? "")?.path ?? "none";
      if (linked.length && !linked.includes(given)) wrong.add(`${d.id}: ${given}, not ${linked.join(" | ")}`);
    }
    expect([...wrong]).toEqual([]);
  });

  it("always has the Mass, its distribution and no part twice", () => {
    for (const d of YEARS) {
      const book = composeMassBook(d, catalog);
      expect(book.parts.length).toBeGreaterThan(0);
      expect(new Set(book.parts.map((p) => p.deckId)).size).toBe(book.parts.length);
      if (d.occasion !== "pascha") expect(kinds(book)).toEqual(expect.arrayContaining(["matins", "liturgy", "faithful", "distribution"]));
    }
  });

  it("has no hours on the nights of the Nativity and the Resurrection, and the Third alone at Pentecost", () => {
    expect(day("2027-01-07").agpeyaHours).toEqual([]);
    expect(kinds(mass("2027-01-07"))).not.toContain("agpeya");
    expect(kinds(mass("2027-05-02"))).not.toContain("agpeya");
    expect(names(mass("2027-06-20"))).toContain("صلوات الأجبية/01 الساعة الثالثة");
  });

  it("raises the evening incense of Lent for the Sundays only", () => {
    expect(kinds(mass("2027-03-14"))).toContain("vespers");
    for (const iso of ["2027-03-09", "2027-03-13", "2027-04-23"]) expect(kinds(mass(iso))).not.toContain("vespers");
    expect(kinds(mass("2027-02-22"))).toContain("vespers"); // Nineveh, Monday
    expect(kinds(mass("2027-02-23"))).not.toContain("vespers");
  });

  it("puts the evening of the Resurrection after its Mass, with the evening of Pentecost's Kneeling", () => {
    const easter = mass("2027-05-02");
    expect(kinds(easter)[0]).toBe("matins");
    expect(easter.parts.at(-1)).toMatchObject({ kind: "vespers", note: "تُصلّى مساء يوم العيد" });
    expect(names(mass("2027-06-20")).at(-1)).toBe("18 عيد العنصرة و صلاة السجدة/06 صلاة السجدة");
  });

  it("blesses the water before matins at the Theophany and not on its second day", () => {
    const k = kinds(mass("2027-01-19"));
    expect(k.indexOf("laqqan")).toBeGreaterThan(-1);
    expect(k.indexOf("laqqan")).toBeLessThan(k.indexOf("matins"));
    expect(kinds(mass("2027-01-20"))).not.toContain("laqqan");
    const apostles = kinds(mass("2027-07-12"));
    expect(apostles.indexOf("laqqan")).toBeGreaterThan(apostles.indexOf("matins"));
  });

  it("keeps St. Mary's distribution for her fast", () => {
    expect(names(mass("2027-07-13"))).toContain("00 القداس السنوى/التوزيع السنوى");
    expect(names(mass("2027-08-10")).join()).toContain("توزيع صوم السيدة العذراء");
  });

  it("has Carnival Sunday's own service and the decks of 24 Bashans inside the Fifty Days", () => {
    expect(day("2027-03-07")).toMatchObject({ id: "rafaa_sunday", isFastDay: false });
    expect(names(mass("2027-03-07")).join()).toContain("03 أحد الرفاع/03 قداس أحد الرفاع");
    const inFifty = YEARS.find((d) => d.id === "entry_egypt" && d.daysFromEaster >= 0 && d.daysFromEaster < 49);
    expect(inFifty && names(composeMassBook(inFifty, catalog)).join()).toContain("أرض مصر وقت الخماسين");
  });

  it("prays the Third and Sixth hours before the Mass of Palm Sunday", () => {
    const k = kinds(mass("2027-04-25"));
    expect(k.indexOf("agpeya")).toBe(k.indexOf("liturgy") - 1);
  });
});

describe("the praises follow the season", () => {
  it("has none from Monday to Friday of Holy Week, and Joyous Saturday's own night", () => {
    for (const iso of ["2027-04-26", "2027-04-28", "2027-04-29", "2027-04-30"]) expect(praise(iso).parts).toEqual([]);
    expect(names(praise("2027-05-01"))).toEqual(["14 البصخة/05 سبت الفرح/01 تسبحة و باكر سبت النور"]);
  });

  it("takes the Theotokia of the season", () => {
    const theotokia = (iso: string) => metaOf.get(praise(iso).parts.find((p) => p.kind === "tasbeha_day")?.deckId ?? "")?.path;
    expect(theotokia("2027-03-16")).toBe("11 الصوم الكبير و صوم نينوى/تسبحة الصوم/الأيام/يوم الثلاثاء.pptx");
    expect(theotokia("2026-12-20")).toBe("26 تسبحة شهر كيهك/الأيام/يوم الأحد.pptx");
    expect(theotokia("2027-01-07")).toMatch(/^05 عيد الميلاد\/الأيام\/يوم الخميس/);
    expect(theotokia("2027-01-19")).toMatch(/^09 عيد الغطاس\/الأيام\/يوم الثلاثاء/);
    expect(theotokia("2026-10-04")).toBe("25 تسبحة/الأيام/يوم الأحد.pptx");
  });

  it("gives a feast its own Psali, Adam or Watos by the weekday, and its doxology only", () => {
    const wrong = new Set<string>();
    for (const d of YEARS) {
      for (const p of composeTasbehaBook(d, catalog).parts) {
        if (!p.sections) continue;
        const own = deckOf(p.deckId).sections.map((s) => s.title.arabic.trim());
        for (const s of p.sections) if (!own.includes(s)) wrong.add(`${d.id}: ${s}`);
        const psali = p.sections[0];
        if (/^إبصالية/.test(psali)) expect(/آدام/.test(psali)).toBe(d.weekday <= 2);
      }
    }
    expect([...wrong]).toEqual([]);
    const nayrouz = praise("2026-09-11").parts.filter((p) => p.kind === "tasbeha_feast"); // a Friday
    expect(nayrouz.map((p) => p.sections?.[0])).toEqual(["إبصالية واطس لعيد النيروز", "ذكصولوجية عيد النيروز"]);
    expect(sectionsOf(deckOf(nayrouz[0].deckId), nayrouz[0]).length).toBeLessThan(deckOf(nayrouz[0].deckId).sections.length);
  });

  it("does not sing the morning doxology on the three nights", () => {
    for (const iso of ["2027-01-07", "2027-01-19", "2027-05-02"]) expect(kinds(praise(iso))).not.toContain("matins_doxology");
    expect(kinds(praise("2027-01-20"))).toContain("matins_doxology");
  });

  it("shows in the vespers praise the Theotokia of the evening it is prayed on, and no other weekday's", () => {
    const linked = (iso: string) => {
      const d = day(iso);
      const book = composeTasbehaBook(d, catalog);
      const vespers = book.parts.find((p) => p.kind === "tasbeha_vespers");
      if (!vespers) throw new Error("no vespers");
      return [...resolveLinks(deckOf(vespers.deckId), d, book, catalog).values()].flat().map((l) => metaOf.get(l.deckId)?.path).filter((p) => /الأيام/.test(p ?? ""));
    };
    expect(linked("2026-10-04")).toEqual(["25 تسبحة/الأيام/يوم السبت.pptx"]);
    expect(linked("2026-12-20")).toEqual(["26 تسبحة شهر كيهك/الأيام/يوم السبت.ppt"]);
    expect(linked("2027-03-14").map((p) => p?.split("/").pop())).toEqual(["يوم السبت عشية.pptx"]); // Sunday's is a part of the book
    for (const d of YEARS) {
      const book = composeTasbehaBook(d, catalog);
      const midnight = book.parts.find((p) => p.kind === "tasbeha_midnight");
      if (!midnight) continue;
      const others = [...resolveLinks(deckOf(midnight.deckId), d, book, catalog).values()].flat().filter((l) => /\/الأيام\//.test(metaOf.get(l.deckId)?.path ?? ""));
      expect(others).toEqual([]);
    }
  });

  it("never repeats a deck in one book, and is empty only in Holy Week", () => {
    for (const d of YEARS) {
      const book = composeTasbehaBook(d, catalog);
      if (d.occasion !== "pascha") expect(book.parts.length).toBeGreaterThanOrEqual(2);
      expect(new Set(book.parts.map((p) => p.deckId)).size).toBe(book.parts.length);
    }
  });
});

it("reads the day's own vespers psalm and Gospel in the veneration of St. Mary", () => {
  const d = day("2027-08-10");
  const book = composeMassBook(d, catalog);
  const veneration = book.parts.find((p) => p.kind === "veneration");
  const links = [...resolveLinks(deckOf(veneration?.deckId ?? ""), d, book, catalog).values()].flat();
  expect(links.filter((l) => l.type === "readings")).toHaveLength(1);
});

it("keeps the 29th festive inside the fasts of the Nativity and the Apostles", () => {
  expect(day("2026-12-08")).toMatchObject({ id: "monthly_29", isFastDay: true, agpeyaHours: ["third", "sixth"] }); // 29 Hator
  const paoni = YEARS.find((d) => d.coptic.month === 10 && d.coptic.day === 29 && d.daysFromEaster >= 50);
  expect(paoni).toMatchObject({ id: "monthly_29", isFastDay: true, fastNameAr: "صوم الرسل" });
});

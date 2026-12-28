import fs from "node:fs";
import path from "node:path";
import { getLiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { composeMassBook, composeTasbehaBook, kindOf, resolveLinks, ROLES, type Catalog, type Deck } from "@/lib/liturgies/books";
import { looksLikeLegacyCoptic } from "@/lib/coptic-legacy";

const DATA = path.join(process.cwd(), "public", "liturgy-data");
const catalog: Catalog = JSON.parse(fs.readFileSync(path.join(DATA, "catalog.json"), "utf8"));
const deck = (id: string): Deck => JSON.parse(fs.readFileSync(path.join(DATA, "decks", `${id}.json`), "utf8"));

function* days(from: string, to: string) {
  const d = new Date(from + "T00:00:00");
  const end = new Date(to + "T00:00:00");
  while (d <= end) {
    yield new Date(d);
    d.setDate(d.getDate() + 1);
  }
}

describe("liturgy data (public/liturgy-data)", () => {
  it("catalog matches the deck files", () => {
    const files = fs.readdirSync(path.join(DATA, "decks")).map((f) => f.replace(/\.json$/, "")).sort();
    expect(catalog.decks.map((d) => d.id).sort()).toEqual(files);
    expect(catalog.decks.length).toBeGreaterThan(350);
  });

  it("every verse is Unicode Coptic (no legacy ASCII-font text) and every section has a valid role", () => {
    const bad: string[] = [];
    for (const meta of catalog.decks) {
      for (const s of deck(meta.id).sections) {
        if (!ROLES.includes(s.speaker)) bad.push(`${meta.path}: role ${s.speaker}`);
        if (!s.verses.length) bad.push(`${meta.path}: empty section ${s.id}`);
        for (const v of s.verses) {
          if (v.coptic && (looksLikeLegacyCoptic(v.coptic) || /[A-Za-z]{3,}/.test(v.coptic))) bad.push(`${meta.path}#${v.slide_number}: ${v.coptic.slice(0, 40)}`);
          if (!v.arabic && !v.coptic && !v.coptic_arabic) bad.push(`${meta.path}#${v.slide_number}: empty verse`);
        }
      }
    }
    expect(bad.slice(0, 20)).toEqual([]);
  });

  it("the Liturgy of the Faithful distinguishes priest, deacon and people", () => {
    const faithful = catalog.decks.find((d) => kindOf(d) === "faithful")!;
    expect(faithful.roles.priest).toBeGreaterThan(50);
    expect(faithful.roles.deacon).toBeGreaterThan(20);
    expect(faithful.roles.people).toBeGreaterThan(50);
  });
});

describe("daily books for every day of 2026–2027", () => {
  for (const date of days("2026-01-01", "2027-12-31")) {
    const day = getLiturgicalDay(date);
    const mass = composeMassBook(day, catalog);
    const tasbeha = composeTasbehaBook(day, catalog);
    const kinds = mass.parts.map((p) => p.kind);
    // The hours of the Pascha replace the praises from Monday to Great Friday; the decks of the Nativity and the
    // Resurrection have no hours before their night Mass (see liturgy-books.test.ts in __tests__/lib).
    const pascha = day.daysFromEaster >= -6 && day.daysFromEaster <= -2;
    const night = day.id === "nativity" || day.id === "easter";
    const ok =
      mass.parts.length > 0 &&
      tasbeha.parts.some((p) => p.kind === "tasbeha_midnight") === !pascha &&
      (day.occasion === "pascha" ||
        ((["matins", "liturgy", "faithful", "distribution"] as const).every((k) => kinds.includes(k)) && kinds.includes("agpeya") === !night));
    if (!ok) {
      it(`${day.date} ${day.id}`, () => {
        expect({ date: day.date, occasion: day.occasion, mass: kinds, tasbeha: tasbeha.parts.map((p) => p.kind) }).toBe("complete");
      });
    }
  }
  it("all days composed", () => expect(true).toBe(true));
});

describe("links resolved for the day", () => {
  const annualMass = catalog.decks.find((d) => d.path.startsWith("00 القداس السنوى/توت،بابه،هاتور/03"))!;
  const faithful = catalog.decks.find((d) => kindOf(d) === "faithful")!;
  const resolve = (iso: string, id: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    const day = getLiturgicalDay(new Date(y, m - 1, d));
    return [...resolveLinks(deck(id), day, composeMassBook(day, catalog), catalog).values()].flat();
  };

  it("weekday readings on a weekday, Sunday readings on a Sunday, synaxarium with the Acts", () => {
    const weekday = resolve("2026-10-14", annualMass.id).filter((l) => l.type === "readings");
    const sunday = resolve("2026-10-18", annualMass.id).filter((l) => l.type === "readings");
    expect(weekday.map((l) => l.slots).flat()).toEqual(expect.arrayContaining(["pauline", "catholic", "acts", "synaxarium", "l_psalm", "l_gospel"]));
    const path = (l: { deckId: string }) => catalog.decks.find((d) => d.id === l.deckId)!.path;
    expect(weekday.every((l) => !path(l).includes("قراءات الأحاد"))).toBe(true);
    expect(sunday.every((l) => !path(l).includes("قراءات الأيام"))).toBe(true);
    expect(sunday.length).toBeGreaterThan(0);
  });

  it("Aspasmos Adam on Sunday–Tuesday, Watos on Wednesday–Saturday", () => {
    const title = (l: { deckId: string }) => catalog.decks.find((d) => d.id === l.deckId)!.path;
    const tuesday = resolve("2026-10-13", faithful.id).map(title);
    const thursday = resolve("2026-10-15", faithful.id).map(title);
    expect(tuesday.some((p) => /الآدام/.test(p))).toBe(true);
    expect(tuesday.some((p) => /الواطس/.test(p))).toBe(false);
    expect(thursday.some((p) => /الواطس/.test(p))).toBe(true);
    expect(thursday.some((p) => /الآدام/.test(p))).toBe(false);
  });
});

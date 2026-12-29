import { getCopticDate } from "@/lib/coptic-date";
import {
  calculateCopticEasterGregorian,
  copticEasterJDN,
  determineLiturgyDayContext,
  getLiturgicalDay,
  jdnToGregorian,
} from "@/lib/coptic-liturgical-engine";

const d = (s: string) => {
  const [y, m, day] = s.split("-").map(Number);
  return new Date(y, m - 1, day);
};
const day = (s: string) => getLiturgicalDay(d(s));

describe("Coptic date conversion", () => {
  it.each([
    ["2025-09-11", 1742, 1, 1],
    ["2023-09-12", 1740, 1, 1], // year after a 6-day Nasie
    ["2026-01-07", 1742, 4, 29],
    ["2024-01-07", 1740, 4, 28], // Nativity on 28 Kiahk in the shifted year
    ["2026-12-12", 1743, 4, 3],
    ["2027-09-11", 1743, 13, 6], // 6th day of Nasie (1743 is a Coptic leap year)
    ["2027-09-12", 1744, 1, 1],
  ])("%s → %i/%i/%i", (g, y, m, dd) => {
    const c = getCopticDate(d(g));
    expect([c.year, c.month, c.day]).toEqual([y, m, dd]);
  });
});

describe("Coptic Easter (Alexandrian computus)", () => {
  it.each([
    [2023, "2023-04-16"], [2024, "2024-05-05"], [2025, "2025-04-20"], [2026, "2026-04-12"],
    [2027, "2027-05-02"], [2028, "2028-04-16"], [2029, "2029-04-08"], [2030, "2030-04-28"],
    [2010, "2010-04-04"], [1983, "1983-05-08"], [2078, "2078-05-08"], // EC-05: earliest and latest, 1901-2099
  ])("%i", (year, expected) => {
    const g = jdnToGregorian(copticEasterJDN(year));
    expect(`${g.year}-${String(g.month).padStart(2, "0")}-${String(g.day).padStart(2, "0")}`).toBe(expected);
    const e = calculateCopticEasterGregorian(year);
    expect([e.getFullYear(), e.getMonth() + 1, e.getDate()]).toEqual(expected.split("-").map(Number));
  });
});

describe("Liturgical day resolution", () => {
  it("today (2026-12-12) is Kiahk, Kiahk tune, Nativity fast with fish", () => {
    const t = day("2026-12-12");
    expect(t.occasion).toBe("kiahk");
    expect(t.tune).toBe("kiahk");
    expect(t.isFastDay).toBe(true);
    expect(t.fishAllowed).toBe(true); // Saturday
    expect(t.agpeyaHours).toEqual(["third", "sixth"]); // Saturday: no 9th hour
  });

  it("Nativity cycle incl. the shifted year and extended paramouns", () => {
    expect(day("2024-01-07").occasion).toBe("nativity");
    expect(day("2024-01-06").occasion).toBe("nativity_paramoun");
    expect(day("2024-01-08").occasion).toBe("nativity_octave");
    expect(day("2026-01-06").occasion).toBe("nativity_paramoun");
    expect(day("2026-01-05").occasion).toBe("kiahk");
    // 7 Jan 2029 is a Sunday → paramoun Fri + Sat
    expect(day("2029-01-05").occasion).toBe("nativity_paramoun");
    expect(day("2029-01-04").occasion).toBe("kiahk");
    // 7 Jan 2030 is a Monday → paramoun Fri, Sat, Sun
    expect(day("2030-01-04").occasion).toBe("nativity_paramoun");
    expect(day("2030-01-03").occasion).toBe("kiahk");
    expect(day("2026-01-14").occasion).toBe("circumcision");
    expect(day("2026-01-19").occasion).toBe("theophany");
    expect(day("2026-01-16").occasion).toBe("theophany_paramoun"); // feast on Monday → 3-day paramoun
    expect(day("2026-01-21").occasion).toBe("cana");
  });

  it("2026 movable cycle", () => {
    expect(day("2026-02-02").id).toBe("jonah_fast");
    expect(day("2026-02-05").id).toBe("jonah_passover");
    expect(day("2026-02-15").occasion).toBe("presentation"); // 8 Amshir, Sunday before Lent
    expect(day("2026-02-16")).toMatchObject({ occasion: "great_lent", lentWeek: 1, agpeyaHours: ["third", "sixth", "ninth", "vespers", "compline"] });
    expect(day("2026-02-22").id).toBe("great_lent_sunday_1");
    expect(day("2026-04-04").id).toBe("lazarus_saturday");
    expect(day("2026-04-05")).toMatchObject({ id: "palm_sunday", tune: "shaanine" });
    expect(day("2026-04-07")).toMatchObject({ occasion: "pascha", tune: "mourning" }); // 29 Baramhat in Holy Week
    expect(day("2026-04-10").id).toBe("good_friday");
    expect(day("2026-04-12").id).toBe("easter");
    expect(day("2026-05-21").id).toBe("ascension");
    expect(day("2026-05-25").occasion).toBe("ascension_period");
    expect(day("2026-05-31").id).toBe("pentecost");
    expect(day("2026-06-01").occasion).toBe("apostles_fast");
    expect(day("2026-07-11").occasion).toBe("apostles_fast");
    expect(day("2026-07-12").occasion).toBe("apostles_feast");
    expect(day("2026-07-13").occasion).toBe("annual");
  });

  it("Annunciation inside Lent overrides the Lenten rite", () => {
    expect(day("2025-04-07").occasion).toBe("annunciation");
  });

  it("fixed seasons", () => {
    expect(day("2025-09-11").id).toBe("nayrouz");
    expect(day("2025-09-20").occasion).toBe("nayrouz");
    expect(day("2025-09-27")).toMatchObject({ occasion: "cross", tune: "shaanine" });
    expect(day("2026-08-10").occasion).toBe("st_mary");
    expect(day("2026-08-19").id).toBe("transfiguration");
    expect(day("2026-08-22").id).toBe("assumption");
    expect(day("2026-11-25").id).toBe("advent");
    expect(day("2026-11-24").occasion).toBe("annual");
    expect(day("2026-11-08").id).toBe("monthly_29"); // 29 Baba 1743
  });

  it("weekly Wednesday/Friday fast outside the Fifty Days", () => {
    expect(day("2025-10-01")).toMatchObject({ occasion: "annual", isFastDay: true, agpeyaHours: ["third", "sixth", "ninth"] });
    expect(day("2025-10-02")).toMatchObject({ isFastDay: false, agpeyaHours: ["third", "sixth"] });
    expect(day("2026-05-06").isFastDay).toBe(false); // Wednesday in the Fifty Days
    expect(day("2026-01-07").isFastDay).toBe(false); // Nativity on a Wednesday
  });

  it("annual book variant follows the seasonal litany", () => {
    expect(day("2025-10-20").annualVariant).toBe("tout-hator");
    expect(day("2026-02-01").annualVariant).toBe("toba-amshir");
    expect(day("2026-07-20").annualVariant).toBe("abib-nasie");
  });

  it("legacy context ignores client-supplied Coptic month/day", () => {
    const ctx = determineLiturgyDayContext(d("2026-01-07"), 1, 1);
    expect(ctx.id).toBe("nativity");
  });
});

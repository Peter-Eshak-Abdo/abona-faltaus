import fs from "node:fs";
import path from "node:path";
import { CONCEPTS, copticNumeral, inTime, periodAt, PERIODS, prayerNow, skyAt } from "@/lib/design-concepts";

const over = "\u0305";

describe("the home page ideas", () => {
  it("writes numbers as the manuscripts do", () => {
    expect(copticNumeral(1)).toBe(`ⲁ${over}`);
    expect(copticNumeral(6)).toBe(`ⲋ${over}`);
    expect(copticNumeral(10)).toBe(`ⲓ${over}`);
    expect(copticNumeral(24)).toBe(`ⲕ${over}ⲇ${over}`);
    expect(copticNumeral(90)).toBe(`ϥ${over}`);
    expect(new Set(Array.from({ length: 99 }, (_, i) => copticNumeral(i + 1))).size).toBe(99);
  });
  it("knows the hour that is prayed and how long until the next, over midnight too", () => {
    expect(prayerNow(6, 0)).toMatchObject({ id: "baker", index: 0, next: "third", minutes: 180 });
    expect(prayerNow(17, 30)).toMatchObject({ id: "sunset", next: "sleep", minutes: 30 });
    expect(prayerNow(23, 0)).toMatchObject({ id: "midnight", next: "baker", minutes: 420 });
    expect(prayerNow(2, 15)).toMatchObject({ id: "midnight", index: 6, next: "baker", minutes: 225 });
  });
  it("says a time in correct Arabic", () => {
    expect(inTime(60, true)).toBe("بعد ساعة");
    expect(inTime(130, true)).toBe("بعد ساعتين و10 دقايق");
    expect(inTime(191, true)).toBe("بعد 3 ساعات و11 دقيقة");
    expect(inTime(2, true)).toBe("بعد دقيقتين");
    expect(inTime(0, true)).toBe("دلوقتي");
    expect(inTime(65, false)).toBe("in 1 h 5 min");
  });
  it("every time of the day has its arrangement, and the sun stands highest at noon", () => {
    for (const [id, p] of Object.entries(PERIODS)) expect(periodAt(p.hour)).toBe(id);
    expect(periodAt(3)).toBe("night");
    expect(skyAt(12)).toEqual({ sun: true, x: 0.5, y: 1 });
    expect(skyAt(0)).toEqual({ sun: false, x: 0.5, y: 1 });
    expect(skyAt(6).y).toBeCloseTo(0);
  });
  it("has its pictures in the gallery and in docs/, on a laptop and a phone", () => {
    for (const { id } of CONCEPTS) for (const screen of ["desktop", "mobile"]) {
      const b = fs.readFileSync(path.join(process.cwd(), "docs/homepage-concepts", `concept-${id}-${screen}.png`));
      expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual(screen === "desktop" ? [2880, 1800] : [780, 1688]);
      expect(fs.existsSync(path.join(process.cwd(), "public/images/concepts", `${id}-${screen}.webp`))).toBe(true);
    }
  });
});

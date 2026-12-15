import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { getLiturgicalDay } from "@/lib/coptic-liturgical-engine";
import {
  LITURGICAL_THEMES,
  LITURGICAL_THEME_KEYS,
  buildPalette,
  contrast,
  liturgicalThemeCss,
  themeKeyForDay,
} from "@/lib/liturgical-themes";
import { liturgicalBootScript, themeTransitions } from "@/lib/liturgical-theme-boot";

const at = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};
const themeOn = (iso: string) => themeKeyForDay(getLiturgicalDay(at(iso)));

describe("liturgical theme engine — calendar mapping (Cairo dates)", () => {
  // Coptic Easter 2027 = 2 May 2027.
  test.each([
    ["2026-09-11", "nayrouz"],
    ["2026-09-27", "cross"],
    ["2026-10-20", "annual"],
    ["2026-11-30", "advent"],
    ["2026-12-14", "kiahk"],
    ["2027-01-07", "nativity"],
    ["2027-01-19", "theophany"],
    ["2027-02-22", "jonah"],
    ["2027-03-20", "great_lent"],
    ["2027-04-25", "palm_sunday"],
    ["2027-04-26", "holy_monday"],
    ["2027-04-27", "holy_tuesday"],
    ["2027-04-28", "holy_wednesday"],
    ["2027-04-29", "covenant_thursday"],
    ["2027-04-30", "good_friday"],
    ["2027-05-01", "bright_saturday"],
    ["2027-05-02", "resurrection"],
    ["2027-05-20", "pentecost"],
    ["2027-06-10", "ascension"],
    ["2027-07-01", "apostles"],
    ["2027-08-15", "st_mary"],
  ])("%s → %s", (date, key) => {
    expect(themeOn(date)).toBe(key);
  });

  test("every theme key is reachable within two years (incl. all seven Holy Week days)", () => {
    const seen = new Set(themeTransitions(at("2026-09-01"), 730).map(([, k]) => k));
    for (const key of LITURGICAL_THEME_KEYS) expect(seen).toContain(key);
  });
});

describe("liturgical theme engine — WCAG AA on every theme, light and dark", () => {
  const hex = (v: string) => /^#[0-9A-F]{6}$/i.test(v);
  for (const key of LITURGICAL_THEME_KEYS) {
    for (const mode of ["light", "dark"] as const) {
      test(`${key} / ${mode}`, () => {
        const t = buildPalette(LITURGICAL_THEMES[key][mode], mode);
        const pairs: Array<[string, string, number]> = [
          ["--foreground", "--background", 7],
          ["--card-foreground", "--card", 7],
          ["--primary-foreground", "--primary", 4.5],
          ["--secondary-foreground", "--secondary", 4.5],
          ["--muted-foreground", "--muted", 4.5],
          ["--muted-foreground", "--background", 4.5],
          ["--muted-foreground", "--card", 4.5],
          ["--accent-foreground", "--accent", 4.5],
          ["--destructive-foreground", "--destructive", 4.5],
          ["--liturgical-text-primary", "--background", 4.5],
          ["--liturgical-text-primary", "--card", 4.5],
          ["--ring", "--background", 3],
        ];
        for (const [fg, bg, min] of pairs) {
          expect(hex(t[fg]) && hex(t[bg])).toBe(true);
          expect({ pair: `${fg} on ${bg}`, ratio: contrast(t[fg], t[bg]) >= min }).toEqual({ pair: `${fg} on ${bg}`, ratio: true });
        }
      });
    }
  }

  test("themes are visually distinct (no two share the same light background + primary)", () => {
    const sig = LITURGICAL_THEME_KEYS.map((k) => {
      const t = buildPalette(LITURGICAL_THEMES[k].light, "light");
      return `${t["--background"]}|${t["--primary"]}`;
    });
    expect(new Set(sig).size).toBe(sig.length);
  });
});

describe("liturgical theme engine — generated CSS and boot script", () => {
  test("app/liturgical-themes.css is up to date (run: node scripts/gen-liturgical-css.mts)", () => {
    const file = readFileSync(path.join(process.cwd(), "app", "liturgical-themes.css"), "utf8").replace(/\r\n/g, "\n");
    expect(file).toBe(liturgicalThemeCss());
  });

  function runBoot(stored: Record<string, string>, now: Date) {
    const attrs: Record<string, string> = {};
    const ctx = {
      document: { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } },
      window: { localStorage: { getItem: (k: string) => stored[k] ?? null } },
      Intl,
      JSON,
      Date: class extends Date {
        constructor() {
          super(now.getTime());
        }
      },
    };
    vm.runInNewContext(liturgicalBootScript(at("2026-12-01")), ctx);
    return attrs["data-liturgical"];
  }

  test("auto mode picks today's occasion from the built-in table", () => {
    expect(runBoot({}, new Date("2027-04-30T10:00:00Z"))).toBe("good_friday");
    expect(runBoot({}, new Date("2026-12-14T10:00:00Z"))).toBe("kiahk");
  });

  test("uses Cairo's date, not UTC (23:30 UTC on 6 Jan is already the Nativity in Cairo)", () => {
    expect(runBoot({}, new Date("2027-01-06T23:30:00Z"))).toBe("nativity");
  });

  test("manual choice wins; 'off' leaves the classic colours; junk is ignored safely", () => {
    expect(runBoot({ "liturgical-theme": "st_mary" }, new Date("2027-04-30T10:00:00Z"))).toBe("st_mary");
    expect(runBoot({ "liturgical-theme": "off" }, new Date("2027-04-30T10:00:00Z"))).toBeUndefined();
    expect(runBoot({ "liturgical-theme": '"><script>' }, new Date("2027-04-30T10:00:00Z"))).toBe("good_friday");
    expect(runBoot({ "liturgical-theme-cache": "{broken" }, new Date("2027-04-30T10:00:00Z"))).toBeUndefined();
  });

  test("fresh client cache for today is preferred over the table", () => {
    expect(
      runBoot({ "liturgical-theme-cache": JSON.stringify({ date: "2027-04-30", key: "palm_sunday" }) }, new Date("2027-04-30T10:00:00Z")),
    ).toBe("palm_sunday");
  });
});

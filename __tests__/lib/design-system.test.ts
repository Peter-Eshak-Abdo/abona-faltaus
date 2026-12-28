/**
 * The unified design system: one palette, one page header, a skeleton per route, no bottom bar, and the pure
 * logic behind the reader, the loaders, the icon gallery and the preferences that follow the account.
 */
import fs from "fs";
import path from "path";
import { pickVariant, LOADER_VARIANTS } from "@/components/loading/CopticLoader";
import legal from "@/lib/legal-docs.json";
import info from "@/lib/info-docs.json";
import { mergeBooks, safePlace, stepChapter, verseRanges } from "@/lib/bible-reader";
import { trimGallery, type GeneratedIcon } from "@/lib/icon-gallery";
import { cleanSnapshot, syncDirection, takeSnapshot } from "@/lib/preference-sync";
import { occasionMessage } from "@/lib/notifications/occasion";
import { audienceFilters } from "@/lib/notifications/schedule";
import { __resetRateLimitsForTests, checkRateLimit, peekRateLimit } from "@/lib/rate-limit";
import { SITE_SECTIONS } from "@/lib/site-sections";
import type { BookObj } from "@/lib/bible-utils";

jest.mock("@/lib/kv-store", () => ({ __esModule: true, default: {} }));
jest.mock("next-intl", () => ({ useTranslations: () => (k: string) => k }));

const ROOT = process.cwd();
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), "utf8");
const walk = (dir: string): string[] =>
  fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
const UI = [...walk("app"), ...walk("components")].filter((f) => f.endsWith(".tsx"));

test("the sections on the home page's ring have room: none lies on another", () => {
  const css = read("app/globals.css");
  const wheel = css.slice(css.indexOf("--item:") - 200, css.indexOf("--item:") + 1200);
  const rem = (name: string) => Number(new RegExp(`--${name}: ([\\d.]+)rem`).exec(wheel)?.[1]);
  expect(wheel).toContain("var(--i) * 360deg / var(--n)"); // the real number of sections, never a fixed one
  const sections = SITE_SECTIONS.filter((s) => s.home).length;
  expect(2 * rem("r") * Math.sin(Math.PI / sections)).toBeGreaterThan(rem("item"));
});

describe("one palette", () => {
  // Colours people choose as content (slide, form and box themes, quiz answers, QR sheets, the projector and the
  // candle scene) keep their own values. Everything else uses the theme tokens.
  const CONTENT = [
    "components/home/MysteriousExperience.tsx",
    "components/slides/PresentationView.tsx",
    "components/quiz/QRCodeSection.tsx",
    "components/quiz/QuizHostGame.tsx",
    "components/quiz/CreateQuizDialog.tsx",
    "app/[locale]/saraha/page.tsx",
    "app/[locale]/exam/quiz/quiz/[quizId]/play/page.tsx",
    "app/[locale]/forms/[formId]/page.tsx",
    "app/[locale]/bible/day/[code]/page.tsx",
  ];
  const FIXED = /\b(?:bg|text|border|from|to|via|ring|fill|stroke|divide|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+/;

  it("has no fixed Tailwind colours outside user-chosen content", () => {
    expect(UI.filter((f) => !CONTENT.includes(f) && FIXED.test(read(f)))).toEqual([]);
  });
});

describe("page shell", () => {
  it("every page has a loading screen", () => {
    const pages = walk("app/[locale]").filter((f) => f.endsWith("/page.tsx"));
    const covered = (f: string) => {
      for (let dir = path.posix.dirname(f); dir !== "app/[locale]"; dir = path.posix.dirname(dir)) if (fs.existsSync(path.join(ROOT, dir, "loading.tsx"))) return true;
      return f === "app/[locale]/page.tsx" ? fs.existsSync(path.join(ROOT, "app/[locale]/loading.tsx")) : false;
    };
    expect(pages.filter((f) => !covered(f) && !f.includes("~offline") && !f.includes("[...rest]"))).toEqual([]);
  });

  it("the old bottom bar is gone", () => {
    expect(fs.existsSync(path.join(ROOT, "components/a11y/SiteFooter.tsx"))).toBe(false);
    expect(UI.filter((f) => /SiteFooter|<footer[^>]*\b(?:fixed|sticky)\b/.test(read(f)))).toEqual([]);
  });

  it("spells the name one way", () => {
    const bad = /فلتاؤوس|فلتاوس|ابونا فلتاؤس|السريانى/;
    expect([...UI, "messages/ar.json", "lib/route-metadata.ts", "lib/orthodox-subbots.ts"].filter((f) => bad.test(read(f)))).toEqual([]);
  });
});

describe("CopticLoader", () => {
  it("has at least five drawings and can pick each of them", () => {
    const names = Object.keys(LOADER_VARIANTS);
    expect(names.length).toBeGreaterThanOrEqual(5);
    expect(new Set(names.map((_, i) => pickVariant((i + 0.5) / names.length)))).toEqual(new Set(names));
    expect(names).toContain(pickVariant(1));
  });
});

describe("info pages", () => {
  it("Arabic and English have the same structure", () => {
    const shape = (v: unknown): unknown => (Array.isArray(v) ? v.map(shape) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "id" ? x : shape(x)])) : typeof v);
    expect(shape(info.en)).toEqual(shape(info.ar));
    for (const doc of ["privacy", "terms"] as const) expect(legal.en[doc].sections.map((s) => s.id)).toEqual(legal.ar[doc].sections.map((s) => s.id));
  });
});

describe("Bible reader", () => {
  const book = (abbrev: string, chapters: number) => ({ abbrev, name: abbrev, chapters: Array.from({ length: chapters }, () => []) }) as unknown as BookObj;
  const books = mergeBooks([book("gn", 2), book("ex", 1)], [book("ex", 1), book("tb", 3)]);

  it("keeps the Arabic order and appends books that exist only in Coptic", () => {
    expect(books.map((b) => [b.abbrev, b.ar, b.cop])).toEqual([["gn", 2, 0], ["ex", 1, 1], ["tb", 0, 3]]);
  });
  it("steps across books and stops at both ends", () => {
    expect(stepChapter(books, { book: 0, chapter: 1 }, 1)).toEqual({ book: 1, chapter: 0 });
    expect(stepChapter(books, { book: 1, chapter: 0 }, -1)).toEqual({ book: 0, chapter: 1 });
    expect(stepChapter(books, { book: 0, chapter: 0 }, -1)).toBeNull();
    expect(stepChapter(books, { book: 2, chapter: 2 }, 1)).toBeNull();
  });
  it("ignores a stored place that does not exist", () => {
    expect(safePlace(books, '{"bIdx":1,"cIdx":0}')).toEqual({ book: 1, chapter: 0 });
    for (const bad of [null, "x", '{"bIdx":9,"cIdx":0}', '{"bIdx":0,"cIdx":-1}']) expect(safePlace(books, bad)).toEqual({ book: 0, chapter: 0 });
  });
  it("cites every selected verse", () => {
    expect(verseRanges([3, 1, 2, 5, 5])).toBe("1-3، 5");
    expect(verseRanges([7])).toBe("7");
  });
});

describe("icon gallery", () => {
  it("drops the oldest pictures that are not favourites", () => {
    const icons = ["new", "mid", "fav", "old"].map((id) => ({ id, isFavorite: id === "fav" }) as GeneratedIcon);
    expect(trimGallery(icons, 3).map((i) => i.id)).toEqual(["new", "mid", "fav"]);
    expect(trimGallery(icons, 2).map((i) => i.id)).toEqual(["new", "fav"]);
  });
});

describe("remaining quota", () => {
  it("is read without using any of it", () => {
    __resetRateLimitsForTests();
    expect(peekRateLimit("quota-test", 3)).toBe(3);
    checkRateLimit("quota-test", { limit: 3, windowMs: 60_000 });
    expect([peekRateLimit("quota-test", 3), peekRateLimit("quota-test", 3)]).toEqual([2, 2]);
  });
});

describe("preferences that follow the account", () => {
  it("keeps only known keys with short text", () => {
    const snap = takeSnapshot((k) => (k === "theme" ? "dark" : k === "tts_voice" ? "x".repeat(500) : null));
    expect(snap).toEqual({ theme: "dark" });
    expect(cleanSnapshot({ theme: "light", evil: "1", tts_speed: 5 })).toEqual({ theme: "light" });
    expect(cleanSnapshot("nope")).toBeNull();
  });
  it("the account wins on a new device or after another device changed it; otherwise this device does", () => {
    const light = { theme: "light" };
    const dark = { theme: "dark" };
    expect(syncDirection(light, light, null)).toBe("none");
    expect(syncDirection(light, null, null)).toBe("push");
    expect(syncDirection({}, null, null)).toBe("none");
    expect(syncDirection(light, dark, null)).toBe("pull");
    expect(syncDirection(light, dark, light)).toBe("pull");
    expect(syncDirection(light, dark, dark)).toBe("push");
  });
});

describe("new reminders", () => {
  it("reach only the people who switched them on", () => {
    for (const kind of ["agpeya", "occasion"] as const) expect(audienceFilters(kind)).toEqual([{ field: "tag", key: `${kind}_enabled`, relation: "=", value: "true" }]);
  });
  it("announce a feast or the first day of a fast, and nothing on other days", () => {
    const plain = { id: "annual", nameAr: "سنوي", isFeast: false, isFastDay: false, season: "annual" } as Parameters<typeof occasionMessage>[0];
    const friday = { ...plain, isFastDay: true, fastNameAr: "صوم الجمعة" };
    const lent = { ...plain, id: "lent", isFastDay: true, fastNameAr: "الصوم الكبير" };
    const feast = { ...plain, id: "nativity", nameAr: "عيد الميلاد المجيد", isFeast: true };
    expect(occasionMessage(plain, plain)).toBeNull();
    expect(occasionMessage(plain, friday)).toBeNull();
    expect(occasionMessage(lent, lent)).toBeNull();
    expect(occasionMessage(plain, lent)?.title).toBe("غداً الصوم الكبير");
    expect(occasionMessage(lent, feast)?.title).toBe("غداً عيد الميلاد المجيد");
  });
});

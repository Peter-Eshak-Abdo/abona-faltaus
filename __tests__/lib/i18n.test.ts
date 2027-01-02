/**
 * Localization contract: ar/en/cop have the same keys, no value is empty, ICU placeholders match,
 * English has no Arabic, and every key used in code exists. New hard-coded Arabic in UI files is
 * rejected by a per-file baseline that may only go down.
 */
import fs from "node:fs";
import path from "node:path";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import cop from "@/messages/cop.json";
import baseline from "../fixtures/hardcoded-arabic.json";

type Tree = { [k: string]: string | string[] | Tree };
const flatten = (t: Tree, prefix = ""): Record<string, string> =>
  Object.entries(t).reduce<Record<string, string>>((out, [k, v]) => {
    if (typeof v === "string") out[prefix + k] = v;
    else if (Array.isArray(v)) v.forEach((x, i) => (out[`${prefix}${k}.${i}`] = x));
    else Object.assign(out, flatten(v, `${prefix}${k}.`));
    return out;
  }, {});

const AR = flatten(ar as Tree);
const EN = flatten(en as Tree);
const COP = flatten(cop as Tree);
const ARABIC = /[ء-ي]/;
/** Names of the languages are written in their own script on purpose. */
const ARABIC_ON_PURPOSE = new Set(["Language.ar", "Parallel.ar"]);

/** ICU arguments: `{name}` or `{count, plural, …}`; the text of a plural branch (`{1 note}`) is not one. */
const placeholders = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\s*[,}]/g)].map((m) => m[1]))].sort();

describe("messages", () => {
  it("has the same keys in every locale", () => {
    const keys = Object.keys(AR).sort();
    expect(Object.keys(EN).sort()).toEqual(keys);
    expect(Object.keys(COP).sort()).toEqual(keys);
  });

  it("has no empty value", () => {
    for (const [name, m] of Object.entries({ AR, EN, COP }))
      expect([name, Object.keys(m).filter((k) => !m[k].trim())]).toEqual([name, []]);
  });

  it("uses the same placeholders in every locale", () => {
    expect(Object.keys(AR).filter((k) => `${placeholders(AR[k])}` !== `${placeholders(EN[k])}`)).toEqual([]);
    expect(Object.keys(AR).filter((k) => `${placeholders(AR[k])}` !== `${placeholders(COP[k])}`)).toEqual([]);
  });

  it("has no Arabic in English or Coptic", () => {
    const leaks = (m: Record<string, string>) => Object.keys(m).filter((k) => ARABIC.test(m[k]) && !ARABIC_ON_PURPOSE.has(k));
    expect(leaks(EN)).toEqual([]);
    expect(leaks(COP)).toEqual([]);
  });

  it("does not leave a sentence identical in Arabic and English", () => {
    // Identical is fine for names, symbols and formats; a real Arabic sentence must be translated.
    expect(Object.keys(AR).filter((k) => AR[k] === EN[k] && ARABIC.test(AR[k]) && !ARABIC_ON_PURPOSE.has(k))).toEqual([]);
  });
});

const ROOT = process.cwd();
function uiFiles(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) return p === "app/api" ? [] : uiFiles(p);
    return p.endsWith(".tsx") ? [p] : [];
  });
}
const FILES = [...uiFiles("app"), ...uiFiles("components")];

describe("code", () => {
  it("only uses keys that exist", () => {
    const missing: string[] = [];
    for (const file of FILES) {
      const src = fs.readFileSync(path.join(ROOT, file), "utf8");
      // A name may be bound to two namespaces in one file (two components): a key must exist in one of them.
      const namespaces = new Map<string, Set<string>>();
      for (const m of src.matchAll(/const (\w+) = (?:await )?(?:useTranslations|getTranslations)\(["']([\w.]+)["']\)/g))
        namespaces.set(m[1], (namespaces.get(m[1]) ?? new Set()).add(m[2]));
      for (const [name, spaces] of namespaces)
        for (const m of src.matchAll(new RegExp(`(?<![\\w.])${name}(?:\\.rich)?\\(["']([\\w.]+)["']`, "g")))
          if (![...spaces].some((ns) => `${ns}.${m[1]}` in AR)) missing.push(`${file}: ${[...spaces]}.${m[1]}`);
    }
    expect(missing).toEqual([]);
  });

  it("adds no new hard-coded Arabic to UI files", () => {
    const found: Record<string, number> = {};
    for (const file of FILES) {
      const src = fs
        .readFileSync(path.join(ROOT, file), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|\s)\/\/.*$/gm, "");
      const n = src.split("\n").filter((l) => ARABIC.test(l)).length;
      if (n) found[file] = n;
    }
    if (process.env.UPDATE_I18N_BASELINE)
      fs.writeFileSync(path.join(ROOT, "__tests__/fixtures/hardcoded-arabic.json"), `${JSON.stringify(found, null, 2)}\n`);
    const allowed = baseline as Record<string, number>;
    // Translate new text in messages/*.json. Scripture and file names stay Arabic: lower or update the baseline.
    expect(Object.entries(found).filter(([f, n]) => n > (allowed[f] ?? 0))).toEqual([]);
  });
});

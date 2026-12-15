/** Coptic is stored in its own Unicode block and always rendered in a Coptic font, left to right. */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const walk = (dir: string, ext: string): string[] =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(p, ext) : e.name.endsWith(ext) ? [p] : [];
  });

/** Greek letters are the classic sign of a bad conversion: they look like Coptic but break search and fonts. */
const COPTIC = "\\u2C80-\\u2CFF\\u03E2-\\u03EF";
const MIXED = new RegExp(`[${COPTIC}][\\u0391-\\u03C9]|[\\u0391-\\u03C9][${COPTIC}]`);

describe("Coptic text", () => {
  it.each(["public/bible-json/coptic_bible.json", "messages/cop.json", "lib/agpeya-data.ts", "lib/coptic-saints-database.ts"])(
    "%s has no replacement, private-use or Greek look-alike characters",
    (file) => {
      const text = read(file);
      expect(text).not.toMatch(/[\uFFFD\uE000-\uF8FF]/);
      expect(text.match(MIXED)?.[0] ?? null).toBeNull();
    },
  );

  it("liturgy data has no replacement or private-use characters", () => {
    const bad = walk("public/liturgy-data", ".json").filter((f) => /[\uFFFD\uE000-\uF8FF]/.test(read(f)));
    expect(bad).toEqual([]);
  });

  it("every lang=\"cop\" element is isolated left to right", () => {
    const bad = [...walk("app", ".tsx"), ...walk("components", ".tsx")].flatMap((f) =>
      [...read(f).matchAll(/<\w+[^<>]*lang="cop"[^<>]*>/g)].filter((m) => !m[0].includes('dir="ltr"')).map((m) => `${f}: ${m[0]}`),
    );
    expect(bad).toEqual([]);
  });

  it("the font swaps, and is preloaded where Coptic is the main text", () => {
    expect(read("app/globals.css")).toMatch(/font-display: swap;\s+src: url\('\/fonts\/noto-sans-coptic\.woff2'\)/);
    expect(read("app/globals.css")).toMatch(/body \[lang="cop"\],\s+\.font-coptic \{\s+font-family: 'Noto Sans Coptic'/);
    expect(read("components/CopticFontPreload.tsx")).toContain('"/fonts/noto-sans-coptic.woff2"');
    expect(fs.existsSync("public/fonts/noto-sans-coptic.woff2")).toBe(true);
    for (const page of ["liturgies", "tasbeha", "prayers", "al7an"]) {
      expect(read(`app/[locale]/${page}/page.tsx`)).toContain("<CopticFontPreload />");
    }
  });
});

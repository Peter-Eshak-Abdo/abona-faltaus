import fs from "node:fs";
import path from "node:path";

// Zod looks for `eval` when it loads: in a page that is a CSP violation on every visit, and 90 KB for nothing.
const ROOT = process.cwd();
const walk = (dir: string): string[] =>
  fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");
const IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/gm;

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? spec.slice(2) : spec.startsWith(".") ? path.join(path.dirname(from), spec) : null;
  if (!base) return null;
  return ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((end) => base + end).find((f) => /\.tsx?$/.test(f) && fs.existsSync(path.join(ROOT, f))) ?? null;
}

test("no client component reaches zod, however far down the imports", () => {
  const start = ["app", "components", "lib"].flatMap(walk).filter((f) => /^\s*["']use client["']/.test(read(f)));
  expect(start.length).toBeGreaterThan(50);
  const from = new Map<string, string | null>(start.map((f) => [path.normalize(f), null]));
  const queue = [...from.keys()];
  const found: string[] = [];
  for (let file = queue.shift(); file; file = queue.shift()) {
    for (const [, spec] of read(file).matchAll(IMPORT)) {
      if (spec === "zod" || spec.startsWith("zod/")) {
        const chain = [spec];
        for (let at: string | null | undefined = file; at; at = from.get(at)) chain.push(at);
        found.push(chain.join(" ← "));
      }
      const next = resolve(file, spec);
      if (next && !from.has(path.normalize(next))) {
        from.set(path.normalize(next), file);
        queue.push(path.normalize(next));
      }
    }
  }
  expect(found).toEqual([]);
});

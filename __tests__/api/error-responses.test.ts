// Route handlers must answer with generic error text and log details server-side (CLAUDE.md):
// exception / provider messages can carry upstream URLs, model names, quota details or stack info.
// Static guard: no response body built from a caught error's message.
import fs from "fs";
import path from "path";

function routeFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return routeFiles(p);
    return e.name === "route.ts" ? [p] : [];
  });
}

const API_DIR = path.join(__dirname, "..", "..", "app", "api");
// details/message fields whose value comes from a caught error
const LEAK = /\b(details|message|error)\s*:\s*(errorMessage\(\s*(err|error|e|lastError)\b|(err|error|e|lastError)\??\.message\b|String\(\s*(err|error|e)\s*\))/;

describe("API error responses", () => {
  const files = routeFiles(API_DIR);

  it("finds the route handlers", () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it.each(files.map((f) => [path.relative(API_DIR, f), f]))("%s does not return caught error text", (_name, file) => {
    const src = fs.readFileSync(file, "utf8");
    const offending = src
      .split(/\r?\n/)
      .map((line, i) => ({ line: line.trim(), n: i + 1 }))
      // only lines that build a JSON response body (console.* logging is fine)
      .filter(({ line }) => LEAK.test(line) && !/^console\./.test(line));
    expect(offending).toEqual([]);
  });
});

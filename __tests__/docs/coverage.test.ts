// docs/EDGE_CASES_200.md and docs/USER_STORIES_200.md name the check behind every row. A renamed or deleted check must
// be followed there, or the lists would promise what nothing proves.
import fs from "node:fs";
import path from "node:path";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const unescape = (text: string) => text.replace(/\\\|/g, "|").replace(/&lt;/g, "<");

describe.each([
  ["docs/EDGE_CASES_200.md", "E"],
  ["docs/USER_STORIES_200.md", "S"],
])("%s", (file, prefix) => {
  const rows = read(file).split(/\r?\n/).filter((line) => new RegExp(`^\\| ${prefix}\\d{3} \\|`).test(line));

  test("has 200 rows, numbered in order, no case twice", () => {
    expect(rows.map((r) => r.slice(2, 6))).toEqual(Array.from({ length: 200 }, (_, i) => `${prefix}${String(i + 1).padStart(3, "0")}`));
    expect(new Set(rows.map((r) => r.split(" | ")[1])).size).toBe(200);
  });

  test("every cited check exists", () => {
    const missing = rows.filter((row) => {
      const cited = /`([^`]+)` › (.+) \|$/.exec(row);
      return !cited || !fs.existsSync(cited[1]) || !read(cited[1]).includes(unescape(cited[2]));
    });
    expect(missing).toEqual([]);
  });
});

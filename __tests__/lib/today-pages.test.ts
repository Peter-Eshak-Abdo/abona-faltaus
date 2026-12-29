import fs from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "../../app/[locale]");
const pages = (fs.readdirSync(root, { recursive: true }) as string[]).filter((f) => f.endsWith("page.tsx"));

// A prerendered page whose first render reads the clock differs from the visitor's render the next day.
const READS_TODAY = /use(?:State|Memo)(?:<[^>]*>)?\(\s*(?:\(\)\s*=>\s*)?[\w(]*(?:new Date\(\)|Date\.now\(\)|egyptToday\(\)|egyptIsoDate\(\))/;

test("pages that open on today's date wait for the browser", () => {
  const reading = pages.filter((f) => READS_TODAY.test(fs.readFileSync(path.join(root, f), "utf8")));
  expect(reading.length).toBeGreaterThan(0);
  // The whole page waits (TodayPage), or only what depends on the clock does (useIsClient: the Agpeya).
  expect(reading.filter((f) => !/<TodayPage|= useIsClient\(\)/.test(fs.readFileSync(path.join(root, f), "utf8")))).toEqual([]);
});

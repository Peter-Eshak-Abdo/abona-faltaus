import fs from "node:fs";
import { AGPEYA_HOURS } from "@/lib/agpeya-data";
import { HOURS, prayerAt } from "@/lib/agpeya-hours";

test("each hour of the clock has its prayer; before six it is still Midnight", () => {
  const at = Object.fromEntries([0, 5, 6, 8, 9, 12, 15, 17, 18, 20, 21, 23].map((h) => [h, prayerAt(h)]));
  expect(at).toEqual({ 0: "midnight", 5: "midnight", 6: "baker", 8: "baker", 9: "third", 12: "sixth", 15: "ninth", 17: "sunset", 18: "sleep", 20: "sleep", 21: "midnight", 23: "midnight" });
});

test("the home page and the Agpeya open the same hour, and the book has it", () => {
  const ids = new Set(AGPEYA_HOURS.map((h) => h.id));
  expect(HOURS.filter((h) => !ids.has(h.id))).toEqual([]);
  for (const file of ["components/home/Widgets.tsx", "app/[locale]/agpeya/page.tsx"]) expect(fs.readFileSync(file, "utf8")).toContain('from "@/lib/agpeya-hours"');
});

test("every hour opens with the same prayers, so the page can show them before the visitor's clock is known", () => {
  expect(new Set(AGPEYA_HOURS.map((h) => JSON.stringify(h.introduction))).size).toBe(1);
});

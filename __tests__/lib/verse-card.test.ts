// The layout of a verse picture, with a ruler that counts letters instead of a canvas.
import { balance, fitTexts, MAX_FONT, MIN_FONT, wrap, type CardText } from "@/lib/verse-card";

const ruler = (s: string) => [...s].length * 10;
const measure = (s: string, _lang: string, size: number) => [...s].length * size * 0.45;
const verse = (text: string, lang: CardText["lang"] = "ar"): CardText => ({ lang, text, ref: "يوحنا ٣: ١٦" });
const LONG = "لأنه هكذا أحب الله العالم حتى بذل ابنه الوحيد لكي لا يهلك كل من يؤمن به بل تكون له الحياة الأبدية";

it("wraps between words, keeps every word, and gives a word that is too wide its own line", () => {
  const lines = wrap(LONG, 200, ruler);
  expect(lines.join(" ")).toBe(LONG);
  expect(lines.every((l) => ruler(l) <= 200)).toBe(true);
  expect(wrap("a verylongword b", 50, ruler)).toEqual(["a", "verylongword", "b"]);
  expect(wrap("  \n ", 50, ruler)).toEqual([]);
});

it("balances the lines: as many as before, without a lonely last word", () => {
  const text = "aaaa bbbb cccc dddd eeee";
  expect(wrap(text, 200, ruler)).toEqual(["aaaa bbbb cccc dddd", "eeee"]);
  const lines = balance(text, 200, ruler);
  expect(lines).toHaveLength(2);
  expect(lines[1].split(" ").length).toBeGreaterThan(1);
  expect(lines.join(" ")).toBe(text);
});

it("a short verse gets the largest letters, a long one smaller letters that still fit", () => {
  expect(fitTexts([verse("الله محبة")], 840, 700, measure)![0].size).toBe(MAX_FONT);
  const [block] = fitTexts([verse(LONG.repeat(3))], 840, 700, measure)!;
  expect(block.size).toBeLessThan(MAX_FONT);
  expect(block.size).toBeGreaterThanOrEqual(MIN_FONT);
  expect(block.height).toBeLessThanOrEqual(700);
  expect(block.lines.every((l) => measure(l, "ar", block.size) <= 840)).toBe(true);
});

it("three languages share one picture; a text that cannot be read is refused, not cut", () => {
  const blocks = fitTexts([verse(LONG), verse("For God so loved the world", "en"), verse("Ⲡⲁⲓⲣⲏϯ ⲅⲁⲣ", "cop")], 840, 700, measure)!;
  expect(blocks.map((b) => b.lang)).toEqual(["ar", "en", "cop"]);
  expect(blocks.reduce((n, b) => n + b.height, 0)).toBeLessThanOrEqual(700);
  expect(fitTexts([verse(LONG.repeat(40))], 840, 700, measure)).toBeNull();
});

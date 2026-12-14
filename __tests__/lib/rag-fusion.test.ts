import { ragQueryTerms, reciprocalRankFusion, TtlCache, withBudget } from "@/lib/rag-fusion";
import { trimHistory } from "@/lib/chat-messages";

describe("ragQueryTerms (Arabic normalization for the full-text arm)", () => {
  test("strips tashkeel, hamza forms, taa marbuta, clitics and stopwords", () => {
    expect(ragQueryTerms("ما هو سرّ التَّناوُل والإفخارستيا؟")).toEqual(["افخارستيا", "تناول", "سر"]);
    expect(ragQueryTerms("لماذا نصوم صوم يونان")).toEqual(["يونان", "نصوم", "صوم"]);
  });

  test("output is letters/digits only — nothing a tsquery could choke on", () => {
    for (const t of ragQueryTerms("الثالوث') | !!& :* \\ (القدوس) <script>")) expect(t).toMatch(/^[\p{L}\p{N}]+$/u);
  });

  test("empty / punctuation-only queries give no terms", () => {
    expect(ragQueryTerms("؟؟ !!")).toEqual([]);
    expect(ragQueryTerms("")).toEqual([]);
  });
});

describe("reciprocalRankFusion", () => {
  const d = (id: string) => ({ id, content: id });
  test("passages both arms agree on rise to the top", () => {
    const fused = reciprocalRankFusion([[d("a"), d("b"), d("c")], [d("c"), d("d"), d("a")]], 3);
    expect(fused.map((x) => x.id)).toEqual(["a", "c", "b"]);
  });
  test("one empty arm leaves the other's order intact", () => {
    expect(reciprocalRankFusion([[d("x"), d("y")], []], 5).map((x) => x.id)).toEqual(["x", "y"]);
  });
});

describe("TtlCache + withBudget", () => {
  test("evicts least recently used and expired entries", () => {
    const c = new TtlCache<number>(2, 1000);
    c.set("a", 1);
    c.set("b", 2);
    c.get("a");
    c.set("c", 3);
    expect(c.get("b")).toBeUndefined();
    expect(c.get("a")).toBe(1);
    jest.useFakeTimers();
    jest.setSystemTime(Date.now() + 5000);
    expect(c.get("a")).toBeUndefined();
    jest.useRealTimers();
  });
  test("slow or failing work resolves to the fallback", async () => {
    await expect(withBudget(new Promise((r) => setTimeout(() => r("late"), 200)), 10, "fb")).resolves.toBe("fb");
    await expect(withBudget(Promise.reject(new Error("x")), 100, "fb")).resolves.toBe("fb");
    await expect(withBudget(Promise.resolve("ok"), 100, "fb")).resolves.toBe("ok");
  });
});

describe("trimHistory", () => {
  const msg = (role: "user" | "assistant", n: number, len = 10) => ({ role, content: `${n}`.padEnd(len, "x") });
  test("keeps the most recent turns and always starts with a user turn", () => {
    const h = Array.from({ length: 30 }, (_, i) => msg(i % 2 ? "assistant" : "user", i));
    const out = trimHistory(h, { maxMessages: 5 });
    expect(out[0].role).toBe("user");
    expect(out[out.length - 1]).toEqual(h[29]);
    expect(out.length).toBeLessThanOrEqual(5);
  });
  test("caps total characters but never drops the latest message", () => {
    const h = [msg("user", 1, 9000), msg("assistant", 2, 9000), msg("user", 3, 9000)];
    const out = trimHistory(h, { maxTotalChars: 5000, maxCharsPerMessage: 4000 });
    expect(out).toHaveLength(1);
    expect(out[0].content.length).toBe(4001); // 4000 + ellipsis
  });
});

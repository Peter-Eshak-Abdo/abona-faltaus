import { escapeLike, normalizeArabicSearch, quotePostgrestValue } from "@/lib/arabic-search";

describe("normalizeArabicSearch", () => {
  it("strips tashkeel so vocalized and plain text match", () => {
    expect(normalizeArabicSearch("فِي الْبَدْءِ خَلَقَ اللهُ")).toBe("في البدء خلق الله");
  });

  it("folds hamza forms, ya and ta marbuta", () => {
    expect(normalizeArabicSearch("أإآٱ")).toBe("اااا");
    expect(normalizeArabicSearch("طوبى")).toBe("طوبي");
    expect(normalizeArabicSearch("كنيسة")).toBe("كنيسه");
  });

  it("removes tatweel and collapses whitespace", () => {
    expect(normalizeArabicSearch("  اللـــه   محبة ")).toBe("الله محبه");
  });

  it("maps Arabic-Indic and Persian digits to ASCII", () => {
    expect(normalizeArabicSearch("يوحنا ٣:١٦")).toBe("يوحنا 3:16");
    expect(normalizeArabicSearch("۱۲۳")).toBe("123");
  });

  it("handles empty / non-string input without throwing", () => {
    expect(normalizeArabicSearch("")).toBe("");
    expect(normalizeArabicSearch(null)).toBe("");
    expect(normalizeArabicSearch(undefined)).toBe("");
    expect(normalizeArabicSearch(42)).toBe("");
    expect(normalizeArabicSearch({})).toBe("");
  });

  it("keeps LTR text lower-cased (RTL/LTR mixing)", () => {
    expect(normalizeArabicSearch("Genesis ١")).toBe("genesis 1");
  });

  it("is idempotent", () => {
    const once = normalizeArabicSearch("الْأَرْضُ ٱلسَّمَاءِ");
    expect(normalizeArabicSearch(once)).toBe(once);
  });
});

describe("escapeLike", () => {
  it("escapes %, _ and backslash so they match literally", () => {
    expect(escapeLike("100%")).toBe("100\\%");
    expect(escapeLike("a_b")).toBe("a\\_b");
    expect(escapeLike("a\\b")).toBe("a\\\\b");
  });
  it("leaves normal text alone", () => {
    expect(escapeLike("الله محبة")).toBe("الله محبة");
  });
});

describe("quotePostgrestValue", () => {
  it("wraps in quotes and escapes quotes/backslashes (filter-injection guard)", () => {
    expect(quotePostgrestValue("a@b.com")).toBe('"a@b.com"');
    expect(quotePostgrestValue('x"),user_id.neq.0,("')).toBe('"x\\"),user_id.neq.0,(\\""');
    expect(quotePostgrestValue("a\\b")).toBe('"a\\\\b"');
  });
});

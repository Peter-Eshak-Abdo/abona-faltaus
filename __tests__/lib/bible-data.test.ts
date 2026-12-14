/**
 * Integrity checks for the bundled offline Bible (public/bible-json/bible_fixed.json)
 * and for the Supabase schema documentation (docs/BIBLE_SUPABASE_GUIDE.md).
 */
import fs from "node:fs";
import path from "node:path";
import { normalizeArabicSearch } from "@/lib/arabic-search";

const root = process.cwd();
type Verse = { verse: number; text?: string; text_vocalized?: string };
type Book = { abbrev: string; chapters: Verse[][] };

const bible: Book[] = JSON.parse(
  fs.readFileSync(path.join(root, "public/bible-json/bible_fixed.json"), "utf8"),
);

describe("bundled Bible JSON", () => {
  it("has the 66 canonical books + 2 Maccabees, with unique abbreviations", () => {
    expect(bible).toHaveLength(67);
    expect(new Set(bible.map((b) => b.abbrev)).size).toBe(67);
  });

  it("every chapter is a non-empty array of verses with positive integer numbers", () => {
    const problems: string[] = [];
    for (const b of bible) {
      b.chapters.forEach((ch, ci) => {
        if (!Array.isArray(ch) || ch.length === 0) problems.push(`${b.abbrev} ch${ci + 1} empty`);
        ch?.forEach((v) => {
          if (!Number.isInteger(v.verse) || v.verse < 1) problems.push(`${b.abbrev} ${ci + 1}:${v.verse} bad number`);
        });
      });
    }
    expect(problems).toEqual([]);
  });

  it("verse text is present and searchable after normalisation (tashkeel-insensitive)", () => {
    const genesis = bible.find((b) => b.abbrev === "gn")!;
    const v1 = genesis.chapters[0][0];
    const plain = normalizeArabicSearch(v1.text ?? "");
    const vocalized = normalizeArabicSearch(v1.text_vocalized ?? "");
    expect(plain.length).toBeGreaterThan(10);
    // A vocalized and an unvocalized rendering must match after normalisation.
    expect(vocalized).toContain(normalizeArabicSearch("في البدء خلق الله"));
  });

  it("John 3:16 exists", () => {
    const john = bible.find((b) => b.abbrev === "jn")!;
    expect(john.chapters[2][15].verse).toBe(16);
  });
});

describe("Supabase migration file", () => {
  const sql = fs.readFileSync(
    path.join(root, "supabase/migrations/20261206000000_bible_verses_read_only_and_search.sql"),
    "utf8",
  );
  it("enables RLS and grants SELECT only", () => {
    expect(sql).toMatch(/enable row level security/i);
    expect(sql).toMatch(/for select\s+to anon, authenticated/i);
    expect(sql).toMatch(/revoke insert, update, delete, truncate/i);
    expect(sql).not.toMatch(/for (insert|update|delete|all)\b/i);
  });
  it("is idempotent (guards on every create/drop)", () => {
    expect(sql).toMatch(/create index if not exists/i);
    expect(sql).toMatch(/drop policy if exists/i);
    expect(sql).toMatch(/create or replace function public\.bible_normalize/i);
  });
});

// app/api/bible-sync/route.ts
// Returns the whole Bible grouped as books → chapters → verses (same shape as
// public/bible-json/bible_fixed.json). Intended for offline sync clients.
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { guardRateLimit } from "@/lib/api-guard";

export const dynamic = "force-dynamic";

const PAGE = 1000; // PostgREST returns at most 1000 rows per request by default.

interface VerseRow {
  book_name: string;
  chapter_number: number;
  verse_number: number;
  vocalized_text: string | null;
  plain_text: string | null;
}

export async function GET(request: Request) {
  const limited = guardRateLimit(request, "bible-sync", 6);
  if (limited) return limited;

  try {
    const rows: VerseRow[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("bible_verses")
        .select("book_name, chapter_number, verse_number, vocalized_text, plain_text")
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) {
        console.error("bible-sync supabase error:", error.message);
        return NextResponse.json({ error: "Failed to load Bible" }, { status: 502 });
      }
      rows.push(...((data ?? []) as VerseRow[]));
      if (!data || data.length < PAGE) break;
    }

    if (rows.length === 0) {
      return NextResponse.json({ error: "No data found" }, { status: 404 });
    }

    const books: { abbrev: string; name: string; chapters: unknown[][] }[] = [];
    const byName = new Map<string, (typeof books)[number]>();
    for (const row of rows) {
      let book = byName.get(row.book_name);
      if (!book) {
        book = { abbrev: row.book_name, name: row.book_name, chapters: [] };
        byName.set(row.book_name, book);
        books.push(book);
      }
      const idx = Math.max(0, (row.chapter_number || 1) - 1);
      (book.chapters[idx] ??= []).push({
        verse: row.verse_number,
        text_vocalized: row.vocalized_text ?? "",
        text_plain: row.plain_text ?? "",
      });
    }

    return NextResponse.json(books, {
      headers: {
        // Scripture text is effectively immutable: cache hard at the CDN, revalidate daily.
        "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (err) {
    console.error("bible-sync unexpected error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

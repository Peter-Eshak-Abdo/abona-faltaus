import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { withErrorHandling, apiError } from "@/lib/api-helpers";
import { guardRateLimit, parseIntParam } from "@/lib/api-guard";
import { escapeLike, normalizeArabicSearch } from "@/lib/arabic-search";

const MAX_QUERY_LENGTH = 100;
const MAX_LIMIT = 100;

export async function GET(req: NextRequest) {
  return withErrorHandling(async () => {
    const limited = guardRateLimit(req, "bible-search", 60);
    if (limited) return limited;

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().slice(0, MAX_QUERY_LENGTH);
    const limit = parseIntParam(searchParams.get("limit"), { min: 1, max: MAX_LIMIT, fallback: 30 });
    const offset = parseIntParam(searchParams.get("offset"), { min: 0, max: 100_000, fallback: 0 });

    if (normalizeArabicSearch(q).length < 2) {
      return NextResponse.json({ verses: [], limit, offset });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseKey) return apiError("Supabase configuration missing", 500);

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const cacheHeaders = { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" };

    const { data, error } = await supabase.rpc("search_bible_verses", {
      search_query: q,
      match_limit: limit,
      match_offset: offset,
    });
    if (!error) {
      return NextResponse.json({ verses: data || [], limit, offset }, { headers: cacheHeaders });
    }

    // Fallback if the RPC has not been installed yet (see supabase/migrations/*).
    // LIKE wildcards in user input are escaped so "%" / "_" cannot widen the match.
    const { data: fallback, error: fallbackError } = await supabase
      .from("bible_verses")
      .select("id, book_name, chapter_number, verse_number, vocalized_text, plain_text")
      .ilike("plain_text", `%${escapeLike(normalizeArabicSearch(q))}%`)
      .order("id", { ascending: true })
      .range(offset, offset + limit - 1);

    if (fallbackError) {
      console.error("bible search failed:", fallbackError.message);
      return apiError("Failed to search Bible verses", 500);
    }
    return NextResponse.json({ verses: fallback || [], limit, offset }, { headers: cacheHeaders });
  });
}

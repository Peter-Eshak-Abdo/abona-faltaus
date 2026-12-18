import { NextResponse } from "next/server";
import { guardRateLimit } from "@/lib/api-guard";
import { EMPTY_SUMMARY, toSummary } from "@/lib/reviews";
import { supabase } from "@/lib/supabase";

/** Stars, number and latest reviews for the home page: the same for everyone, no account needed. */
export async function GET(request: Request) {
  const limited = guardRateLimit(request, "reviews-summary", 60);
  if (limited) return limited;
  const { data, error } = await supabase.rpc("review_summary", { recent_count: 3 });
  if (error) {
    // The page shows its invitation without numbers.
    console.error("[reviews/summary]", error.code, error.message);
    return NextResponse.json(EMPTY_SUMMARY, { headers: { "Cache-Control": "public, max-age=0, s-maxage=30" } });
  }
  return NextResponse.json(toSummary(data), { headers: { "Cache-Control": "public, max-age=60, s-maxage=120, stale-while-revalidate=3600" } });
}

import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { guardRateLimit } from "@/lib/api-guard";

function toIndex(value: string | null, max: number): number | null {
  if (value === null || !/^\d{1,6}$/.test(value)) return null;
  const n = Number(value);
  return n >= 0 && n <= max ? n : null;
}

// Opened from a push-notification deep link, hence GET. It is idempotent (upsert) and only
// ever writes a favourite for the *signed-in* user; SameSite=Lax cookies are sent on
// top-level navigations only, so the action can't be triggered cross-site by <img>/fetch.
export async function GET(request: Request) {
  const limited = guardRateLimit(request, "add-fav", 30);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const bIdx = toIndex(searchParams.get("bIdx"), 200);
  const cIdx = toIndex(searchParams.get("cIdx"), 400);
  const vNum = toIndex(searchParams.get("vNum"), 1000);

  if (bIdx === null || cIdx === null || vNum === null) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const supabase = await createClient();
  // getUser() validates the JWT with the Auth server (getSession() only decodes the cookie).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL("/auth/signin", request.url));
  }

  const { error } = await supabase.from("bible_favorites").upsert(
    { user_id: user.id, book_idx: bIdx, chapter_idx: cIdx, verse_num: vNum },
    { onConflict: "user_id,book_idx,chapter_idx,verse_num" },
  );
  if (error) console.error("add-fav-from-notification:", error.message);

  return NextResponse.redirect(new URL("/bible/favorites", request.url));
}

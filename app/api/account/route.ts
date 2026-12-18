import { NextResponse } from "next/server";
import { z } from "zod";
import { guardMutation } from "@/lib/api-guard";
import { cleanSnapshot } from "@/lib/preference-sync";
import { cleanTotals, mergeTotals } from "@/lib/quiz-results";
import { sanitizeInput } from "@/lib/security-validation";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

// A member's own small changes: preferences, name, favourite verses, quiz totals. The screens send them through
// lib/offline/background-sync.ts, so a change made without a connection arrives later, possibly twice and from the
// service worker. Every action is therefore repeatable without effect (sets, deletes, maxima).
// All writes run as the signed-in user under RLS; the body never says whose they are.
const Verse = z.object({ book: z.number().int().min(0).max(100), chapter: z.number().int().min(0).max(200), verse: z.number().int().min(0).max(400) });
const Change = z.discriminatedUnion("action", [
  z.object({ action: z.literal("preferences"), preferences: z.record(z.string().max(64), z.string().max(400)) }),
  z.object({ action: z.literal("name"), name: z.string().trim().min(1).max(100) }),
  z.object({ action: z.literal("favorites"), add: z.array(Verse).max(200).default([]), remove: z.array(Verse).max(200).default([]) }),
  z.object({ action: z.literal("quiz"), totals: z.record(z.string().max(32), z.number()) }),
]);

export async function POST(request: Request) {
  const blocked = guardMutation(request, "account", { perMinute: 60, maxBytes: 32_768 });
  if (blocked) return blocked;
  const parsed = Change.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid change" }, { status: 400 });
  const change = parsed.data;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({ error: "Sign in first", code: "signed_out" }, { status: 401 });

  let error: { code?: string; message?: string } | null = null;
  if (change.action === "preferences") {
    ({ error } = await supabase.auth.updateUser({ data: { preferences: cleanSnapshot(change.preferences) } }));
  } else if (change.action === "quiz") {
    const quiz = mergeTotals(cleanTotals(user.user_metadata?.quiz), cleanTotals(change.totals));
    ({ error } = await supabase.auth.updateUser({ data: { quiz } }));
  } else if (change.action === "name") {
    const name = sanitizeInput(change.name);
    if (!name) return NextResponse.json({ error: "Invalid change" }, { status: 400 });
    ({ error } = await supabase.from("profiles").update({ full_name: name }).eq("id", user.id));
  } else {
    const row = (v: z.infer<typeof Verse>) => ({ book_idx: v.book, chapter_idx: v.chapter, verse_num: v.verse, user_id: user.id });
    if (change.add.length) ({ error } = await supabase.from("bible_favorites").upsert(change.add.map(row), { onConflict: "user_id, book_idx, chapter_idx, verse_num" }));
    for (const verse of error ? [] : change.remove) {
      ({ error } = await supabase.from("bible_favorites").delete().match(row(verse)));
      if (error) break;
    }
  }
  if (error) {
    console.error(`[account] ${change.action}:`, error.code, error.message);
    return NextResponse.json({ error: "The change was not saved" }, { status: 503 });
  }
  return NextResponse.json({ success: true });
}

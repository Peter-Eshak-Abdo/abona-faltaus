import { after, NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { guardMutation, guardRateLimit, parseIntParam } from "@/lib/api-guard";
import { egyptTime } from "@/lib/errors/report";
import { idempotencyKey } from "@/lib/idempotency";
import { sendOwnerMail } from "@/lib/mailer";
import { sendAdminNotification } from "@/lib/onesignal";
import { notMigrated, parseReview, REVIEW_COLUMNS, REVIEW_STARS, reviewAuthor, REVIEWS_PAGE_SIZE, toReview, type ReviewPage, type ReviewRow } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";

// Node: the owner's e-mail may go over SMTP.
export const runtime = "nodejs";
export const maxDuration = 30;

const signInFirst = () => NextResponse.json({ error: "Sign in first", code: "signed_out" }, { status: 401 });
const unavailable = (error: { code?: string; message?: string } | null) => {
  console.error("[reviews]", error?.code, error?.message);
  return NextResponse.json({ error: "Reviews are unavailable right now", code: notMigrated(error) ? "not_ready" : "failed" }, { status: 503 });
};

/** Every approved review, newest first, for signed-in members (RLS says the same). */
export async function GET(request: Request) {
  const limited = guardRateLimit(request, "reviews-read", 60);
  if (limited) return limited;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return signInFirst();

  const page = parseIntParam(new URL(request.url).searchParams.get("page"), { min: 1, max: 1000, fallback: 1 });
  const from = (page - 1) * REVIEWS_PAGE_SIZE;
  const [list, own] = await Promise.all([
    supabase
      .from("reviews")
      .select(REVIEW_COLUMNS, { count: "exact" })
      .eq("status", "approved")
      .order("updated_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + REVIEWS_PAGE_SIZE - 1),
    supabase.from("reviews").select(REVIEW_COLUMNS).eq("user_id", user.id).maybeSingle(),
  ]);
  // PGRST103: a page after the last one (reviews were deleted meanwhile) is an empty page.
  if (list.error && list.error.code !== "PGRST103") return unavailable(list.error);
  if (own.error) return unavailable(own.error);
  const total = list.count ?? 0;
  const body: ReviewPage = {
    reviews: ((list.data ?? []) as ReviewRow[]).map((r) => toReview(r, user.id)),
    mine: own.data ? toReview(own.data as ReviewRow, user.id) : null,
    page,
    pages: Math.max(1, Math.ceil(total / REVIEWS_PAGE_SIZE)),
    total,
  };
  return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
}

type Saved = { state: "new" | "updated" | "unchanged"; row: ReviewRow };

/** One review per account: changes the member's own one, or adds it. */
async function save(supabase: SupabaseClient, user: User, input: { rating: number; comment: string }): Promise<Saved | { error: { code?: string; message?: string } }> {
  const values = { ...input, ...reviewAuthor(user.user_metadata) };
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = await supabase.from("reviews").select(REVIEW_COLUMNS).eq("user_id", user.id).maybeSingle();
    if (before.error) return { error: before.error };
    const old = before.data as ReviewRow | null;
    if (old && old.rating === input.rating && old.comment === input.comment) return { state: "unchanged", row: old };
    const query = old ? supabase.from("reviews").update(values).eq("user_id", user.id) : supabase.from("reviews").insert({ ...values, user_id: user.id });
    const after = await query.select(REVIEW_COLUMNS).single();
    if (!after.error) return { state: old ? "updated" : "new", row: after.data as ReviewRow };
    if (after.error.code !== "23505") return { error: after.error };
    // Sent twice at the same moment (two tabs, a replay): the second one is a change of the first.
  }
  return { error: { message: "conflict" } };
}

export async function POST(request: Request) {
  const refused = guardMutation(request, "reviews-write", { perMinute: 6, maxBytes: 8_192 });
  if (refused) return refused;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return signInFirst();
  const input = parseReview(await request.json().catch(() => null));
  if (!input) return NextResponse.json({ error: "Invalid review", code: "invalid" }, { status: 400 });

  const saved = await save(supabase, user, input);
  if ("error" in saved) return unavailable(saved.error);

  if (saved.state !== "unchanged") {
    const { row, state } = saved;
    const name = row.display_name ?? "—";
    const stars = "★".repeat(row.rating) + "☆".repeat(REVIEW_STARS - row.rating);
    const key = idempotencyKey(request) ?? `${row.id}-${Date.parse(row.updated_at)}`;
    // After the answer: a slow or broken mail server neither delays nor undoes the review.
    after(async () => {
      await Promise.allSettled([
        sendOwnerMail({
          subject: `${state === "new" ? "تقييم جديد" : "تعديل تقييم"} ${stars} — ${name}`,
          rows: [
            ["الاسم", name],
            ["البريد", user.email ?? "—"],
            ["معرّف الحساب", user.id],
            ["التقييم", `${stars} (${row.rating}/${REVIEW_STARS})`],
            ["التعليق", row.comment],
            ["الوقت", egyptTime(new Date(row.updated_at))],
          ],
          idempotencyKey: `review-${key}`,
          replyTo: user.email,
        }),
        sendAdminNotification({ title: `${state === "new" ? "تقييم جديد" : "تعديل تقييم"} ${stars} — ${name}`, message: row.comment.slice(0, 100), url: "/admin/reviews" }),
      ]);
    });
  }
  return NextResponse.json({ state: saved.state, review: toReview(saved.row, user.id) }, { status: saved.state === "new" ? 201 : 200 });
}

export async function DELETE(request: Request) {
  const refused = guardMutation(request, "reviews-write", { perMinute: 6, maxBytes: 1_024 });
  if (refused) return refused;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return signInFirst();
  const { error } = await supabase.from("reviews").delete().eq("user_id", auth.user.id);
  return error ? unavailable(error) : NextResponse.json({ ok: true });
}

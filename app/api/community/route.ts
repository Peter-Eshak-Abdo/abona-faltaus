import { after, NextResponse } from "next/server";
import { guardKeyRateLimit, guardMutation, guardRateLimit, parseIntParam, UUID_RE } from "@/lib/api-guard";
import { FEED_PAGE_SIZE, POST_KINDS, type CommunityComment, type CommunityPost, type FeedPage, type PostKind } from "@/lib/community";
import { ActionSchema, judge, PostSchema } from "@/lib/community/schemas";
import { member, refusal, safely, signInFirst } from "@/lib/community/server";
import { egyptTime } from "@/lib/errors/report";
import { idempotencyKey } from "@/lib/idempotency";
import { sendOwnerMail } from "@/lib/mailer";
import { sendAdminNotification } from "@/lib/onesignal";
import { reviewAuthor } from "@/lib/reviews";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

// Node: the owner's e-mail may go over SMTP.
export const runtime = "nodejs";
export const maxDuration = 30;

const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };
const KIND_NAMES: Record<PostKind, string> = { discussion: "سؤال أو نقاش", reflection: "تأمل", prayer: "طلب صلاة" };

/** Members only. `?post=<id>`: one post with its comments; otherwise a page of the feed. */
export async function GET(request: Request) {
  const limited = guardRateLimit(request, "community-read", 90);
  if (limited) return limited;
  return safely(async () => {
    const user = await member();
    if (!user) return signInFirst();
    const params = new URL(request.url).searchParams;

    const id = params.get("post");
    if (id !== null) {
      if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid post", code: "invalid" }, { status: 400 });
      const [post, comments] = await Promise.all([
        supabaseAdmin.rpc("community_feed", { p_viewer: user.id, p_post: id }),
        supabaseAdmin.rpc("community_thread", { p_viewer: user.id, p_post: id }),
      ]);
      if (post.error || comments.error) return refusal(post.error ?? comments.error);
      const found = (post.data as { posts: CommunityPost[] }).posts[0];
      if (!found) return NextResponse.json({ error: "This post is not open", code: "community_closed" }, { status: 404 });
      return NextResponse.json({ post: found, comments: comments.data as CommunityComment[] }, PRIVATE);
    }

    const kind = POST_KINDS.find((k) => k === params.get("kind")) ?? null;
    const page = parseIntParam(params.get("page"), { min: 1, max: 1000, fallback: 1 });
    const { data, error } = await supabaseAdmin.rpc("community_feed", { p_viewer: user.id, p_kind: kind, p_limit: FEED_PAGE_SIZE, p_offset: (page - 1) * FEED_PAGE_SIZE });
    if (error) return refusal(error);
    const feed = data as { total: number; muted?: number; posts: CommunityPost[] };
    const body: FeedPage = { posts: feed.posts, muted: feed.muted ?? 0, page, pages: Math.max(1, Math.ceil(feed.total / FEED_PAGE_SIZE)) };
    return NextResponse.json(body, PRIVATE);
  });
}

/** Tells the owner that something waits for a decision; after the answer, and never in its way. */
function tellOwner(subject: string, rows: [string, string][], idempotency: string) {
  after(async () => {
    await Promise.allSettled([
      sendOwnerMail({ subject, rows: [...rows, ["الوقت", egyptTime(new Date())]], idempotencyKey: `community-${idempotency}` }),
      sendAdminNotification({ title: subject, message: "افتح قائمة المراجعة", url: "/admin/community" }),
    ]);
  });
}

/** A new post. Never public before an admin approves it; refused at once when the filter is sure. */
export async function POST(request: Request) {
  const refused = guardMutation(request, "community-post", { perMinute: 5, maxBytes: 32_768 });
  if (refused) return refused;
  return safely(async () => {
    const user = await member();
    if (!user) return signInFirst();
    const parsed = PostSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid post", code: "invalid" }, { status: 400 });
    const { kind, title, body, anonymous } = parsed.data;
    const { display_name } = reviewAuthor(user.user_metadata);
    const verdict = judge(anonymous ? null : display_name, title, body);
    if (verdict.decision === "block") return NextResponse.json({ error: "The text breaks the guidelines", code: "blocked", flags: verdict.flags }, { status: 422 });

    // The queue's key is the row's id: a post sent twice is stored once.
    const id = idempotencyKey(request) ?? crypto.randomUUID();
    const { error } = await supabaseAdmin.from("community_posts").insert({ id, user_id: user.id, kind, title, body, anonymous, display_name, flags: verdict.flags });
    const crisis = verdict.flags.includes("crisis");
    if (error?.code === "23505") return NextResponse.json({ id, status: "pending", crisis });
    if (error) return refusal(error);
    tellOwner(
      `${crisis ? "عاجل: عضو محتاج مساعدة" : "مشاركة جديدة تنتظر المراجعة"} — ${KIND_NAMES[kind]}`,
      [["العنوان", title], ["النص", body], ["الاسم", anonymous ? "بدون اسم" : (display_name ?? "—")], ["ملاحظات الفلتر", verdict.flags.join(", ") || "—"]],
      id,
    );
    return NextResponse.json({ id, status: "pending", crisis }, { status: 201 });
  });
}

/** Comment, pray, report, hide a member, or change and delete one's own. */
export async function PATCH(request: Request) {
  const refused = guardMutation(request, "community-act", { perMinute: 30, maxBytes: 16_384 });
  if (refused) return refused;
  return safely(async () => {
    const user = await member();
    if (!user) return signInFirst();
    const busy = guardKeyRateLimit(`community-act:${user.id}`, 40);
    if (busy) return busy;
    const parsed = ActionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid action", code: "invalid" }, { status: 400 });
    const act = parsed.data;

    if (act.action === "comment") {
      const { display_name } = reviewAuthor(user.user_metadata);
      const verdict = judge(display_name, act.body);
      if (verdict.decision === "block") return NextResponse.json({ error: "The text breaks the guidelines", code: "blocked", flags: verdict.flags }, { status: 422 });
      const id = idempotencyKey(request) ?? crypto.randomUUID();
      const status = verdict.decision === "allow" ? "approved" : "pending";
      const crisis = verdict.flags.includes("crisis");
      const { error } = await supabaseAdmin.from("community_comments").insert({ id, post_id: act.id, user_id: user.id, body: act.body, display_name, status, flags: verdict.flags });
      if (error && error.code !== "23505") return refusal(error);
      if (!error && status === "pending")
        tellOwner(`${crisis ? "عاجل: عضو محتاج مساعدة" : "تعليق ينتظر المراجعة"}`, [["النص", act.body], ["الاسم", display_name ?? "—"], ["ملاحظات الفلتر", verdict.flags.join(", ")]], id);
      return NextResponse.json({ id, status, crisis }, { status: 201 });
    }

    if (act.action === "unmute_all") {
      const { error } = await supabaseAdmin.from("community_mutes").delete().eq("user_id", user.id);
      return error ? refusal(error) : NextResponse.json({ ok: true });
    }
    if (act.action === "mute") {
      const { data, error } = await supabaseAdmin.rpc("community_mute", { p_viewer: user.id, p_target: act.target, p_id: act.id });
      if (error) return refusal(error);
      return data ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "This post is not open", code: "community_closed" }, { status: 404 });
    }
    // A changed post is a new text: it waits for an admin again.
    if (act.action === "edit") {
      const { display_name } = reviewAuthor(user.user_metadata);
      const verdict = judge(display_name, act.title, act.body);
      if (verdict.decision === "block") return NextResponse.json({ error: "The text breaks the guidelines", code: "blocked", flags: verdict.flags }, { status: 422 });
      const { data, error } = await supabaseAdmin
        .from("community_posts")
        .update({ title: act.title, body: act.body, flags: verdict.flags, status: "pending", review_note: null })
        .eq("id", act.id)
        .eq("user_id", user.id)
        .select("id")
        .maybeSingle();
      if (error) return refusal(error);
      if (!data) return NextResponse.json({ error: "This post is not open", code: "community_closed" }, { status: 404 });
      const crisis = verdict.flags.includes("crisis");
      tellOwner(crisis ? "عاجل: عضو محتاج مساعدة" : "مشاركة اتعدلت وتنتظر المراجعة", [["العنوان", act.title], ["النص", act.body], ["ملاحظات الفلتر", verdict.flags.join(", ") || "—"]], `edit-${act.id}-${Date.now()}`);
      return NextResponse.json({ id: act.id, status: "pending", crisis });
    }

    // Praying for or reporting something the member cannot see would tell that it exists.
    if (act.action !== "delete") {
      const onPost = act.action === "pray" || act.target === "post";
      const { data, error } = await supabaseAdmin.from(onPost ? "community_posts" : "community_comments").select("id").eq("id", act.id).eq("status", "approved").maybeSingle();
      if (error) return refusal(error);
      if (!data) return NextResponse.json({ error: "This post is not open", code: "community_closed" }, { status: 404 });
    }

    if (act.action === "pray") {
      const row = { post_id: act.id, user_id: user.id };
      const { error } = act.on
        ? await supabaseAdmin.from("community_prayers").upsert(row, { onConflict: "post_id,user_id", ignoreDuplicates: true })
        : await supabaseAdmin.from("community_prayers").delete().match(row);
      return error ? refusal(error) : NextResponse.json({ ok: true });
    }
    if (act.action === "report") {
      const { error } = await supabaseAdmin.from("community_reports").insert({ [act.target === "post" ? "post_id" : "comment_id"]: act.id, user_id: user.id, reason: act.reason, note: act.note || null });
      // Reported twice by the same member: already counted.
      if (error && error.code !== "23505") return refusal(error);
      if (!error) tellOwner(`بلاغ عن ${act.target === "post" ? "مشاركة" : "تعليق"}`, [["السبب", act.reason], ["ملاحظة", act.note || "—"]], `report-${act.id}-${user.id}`);
      return NextResponse.json({ ok: true });
    }
    const { error } = await supabaseAdmin.from(act.target === "post" ? "community_posts" : "community_comments").delete().eq("id", act.id).eq("user_id", user.id);
    return error ? refusal(error) : NextResponse.json({ ok: true });
  });
}

import { after, NextResponse } from "next/server";
import { guardMutation, guardRateLimit } from "@/lib/api-guard";
import { isAdminUser } from "@/lib/api-helpers";
import type { AuditEntry, QueueItem } from "@/lib/community";
import { ModerationSchema } from "@/lib/community/schemas";
import { member, refusal, safely } from "@/lib/community/server";
import { sendPushNotification } from "@/lib/onesignal";
import { notMigrated } from "@/lib/reviews";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });
const VIEWS = ["pending", "reported", "approved", "rejected"] as const;

/** Writes down what an admin decided. The decision stands also when the log is not there yet (migration 20270102000000). */
async function log(entry: { admin_id: string; action: AuditEntry["action"]; target: AuditEntry["target"]; target_id?: string; member_id?: string; excerpt?: string | null; note?: string }) {
  const { error } = await supabaseAdmin.from("community_audit").insert({ ...entry, note: entry.note || null });
  if (error && !notMigrated(error)) console.error("[community] audit", error.code, error.message);
}
/** The first words of a text: the log must say what it was after it is deleted. */
async function excerptOf(target: "post" | "comment", id: string): Promise<{ excerpt: string; member_id: string } | null> {
  const { data } = target === "post" ? await supabaseAdmin.from("community_posts").select("user_id, title").eq("id", id).maybeSingle() : await supabaseAdmin.from("community_comments").select("user_id, body").eq("id", id).maybeSingle();
  if (!data) return null;
  return { excerpt: [...("title" in data ? String(data.title) : String(data.body))].slice(0, 150).join(""), member_id: String(data.user_id) };
}

/** The moderation queue: cries for help first, then what was reported most, then the oldest. */
export async function GET(request: Request) {
  const limited = guardRateLimit(request, "admin-community", 60);
  if (limited) return limited;
  return safely(async () => {
    if (!isAdminUser(await member())) return forbidden();
    if (new URL(request.url).searchParams.get("status") === "log") {
      const { data, error } = await supabaseAdmin.from("community_audit").select("id, action, target, excerpt, note, created_at").order("id", { ascending: false }).limit(200);
      return error ? refusal(error) : NextResponse.json({ log: data as AuditEntry[] }, { headers: { "Cache-Control": "private, no-store" } });
    }
    const view = VIEWS.find((v) => v === new URL(request.url).searchParams.get("status")) ?? "pending";
    const { data, error } = await supabaseAdmin.rpc("community_queue", { p_status: view });
    if (error) return refusal(error);
    return NextResponse.json({ items: data as QueueItem[] }, { headers: { "Cache-Control": "private, no-store" } });
  });
}

export async function POST(request: Request) {
  const refused = guardMutation(request, "admin-community", { perMinute: 60, maxBytes: 8_192 });
  if (refused) return refused;
  return safely(async () => {
    const admin = await member();
    if (!admin || !isAdminUser(admin)) return forbidden();
    const parsed = ModerationSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid decision" }, { status: 400 });
    const act = parsed.data;

    if (act.action === "ban") {
      if (act.user === admin.id) return NextResponse.json({ error: "Invalid decision" }, { status: 400 });
      const bans = supabaseAdmin.from("community_bans");
      const { error } = act.days
        ? await bans.upsert({ user_id: act.user, until: new Date(Date.now() + act.days * 86_400_000).toISOString(), reason: act.note || null })
        : await bans.delete().eq("user_id", act.user);
      if (error) return refusal(error);
      await log({ admin_id: admin.id, action: act.days ? "banned" : "unbanned", target: "member", member_id: act.user, note: act.note });
      return NextResponse.json({ ok: true });
    }

    const what = await excerptOf(act.target, act.id);
    if (!what) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const entry = { admin_id: admin.id, action: act.action, target: act.target, target_id: act.id, ...what, note: act.note };
    if (act.action === "deleted") {
      const { error } = await supabaseAdmin.from(act.target === "post" ? "community_posts" : "community_comments").delete().eq("id", act.id);
      if (error) return refusal(error);
      await log(entry);
      return NextResponse.json({ ok: true });
    }

    const { data: author, error } = await supabaseAdmin.rpc("community_moderate", { p_target: act.target, p_id: act.id, p_status: act.action, p_admin: admin.id, p_note: act.note || null });
    if (error) return refusal(error);
    if (!author) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await log(entry);
    if (act.target === "post" && author !== admin.id)
      after(() => sendPushNotification(String(author), act.action === "approved" ? "مشاركتك اتنشرت في مجتمع الموقع." : "مشاركتك ما اتنشرتش. افتح المجتمع لمعرفة السبب.").catch(() => undefined));
    return NextResponse.json({ ok: true });
  });
}

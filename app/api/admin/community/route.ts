import { after, NextResponse } from "next/server";
import { guardMutation, guardRateLimit } from "@/lib/api-guard";
import { isAdminUser } from "@/lib/api-helpers";
import type { QueueItem } from "@/lib/community";
import { ModerationSchema } from "@/lib/community/schemas";
import { member, refusal, safely } from "@/lib/community/server";
import { sendPushNotification } from "@/lib/onesignal";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });
const VIEWS = ["pending", "reported", "approved", "rejected"] as const;

/** The moderation queue: cries for help first, then what was reported most, then the oldest. */
export async function GET(request: Request) {
  const limited = guardRateLimit(request, "admin-community", 60);
  if (limited) return limited;
  return safely(async () => {
    if (!isAdminUser(await member())) return forbidden();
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
      return error ? refusal(error) : NextResponse.json({ ok: true });
    }

    const { data: author, error } = await supabaseAdmin.rpc("community_moderate", { p_target: act.target, p_id: act.id, p_status: act.action, p_admin: admin.id, p_note: act.note || null });
    if (error) return refusal(error);
    if (!author) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (act.target === "post" && author !== admin.id)
      after(() => sendPushNotification(String(author), act.action === "approved" ? "مشاركتك اتنشرت في مجتمع الموقع." : "مشاركتك ما اتنشرتش. افتح المجتمع لمعرفة السبب.").catch(() => undefined));
    return NextResponse.json({ ok: true });
  });
}

import { NextResponse } from "next/server";
import { guardMutation, guardRateLimit, UUID_RE } from "@/lib/api-guard";
import { isAdminUser } from "@/lib/api-helpers";
import { member, refusal, safely } from "@/lib/community/server";
import { FEEDBACK_KINDS, FEEDBACK_STATUSES, type FeedbackItem } from "@/lib/site-feedback";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

const PAGE = 50;
const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });
const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };

/** The inbox (`?status=&category=&page=`), or the picture of one note (`?picture=<id>`). */
export async function GET(request: Request) {
  const limited = guardRateLimit(request, "admin-feedback", 60);
  if (limited) return limited;
  return safely(async () => {
    if (!isAdminUser(await member())) return forbidden();
    const params = new URL(request.url).searchParams;
    const table = supabaseAdmin.from("site_feedback");
    const picture = params.get("picture");
    if (picture) {
      if (!UUID_RE.test(picture)) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const { data, error } = await table.select("screenshot").eq("id", picture).maybeSingle();
      return error ? refusal(error) : NextResponse.json({ screenshot: data?.screenshot ?? null }, PRIVATE);
    }
    const status = FEEDBACK_STATUSES.find((s) => s === params.get("status"));
    const category = FEEDBACK_KINDS.find((k) => k === params.get("category"));
    const from = Math.max(0, Number.parseInt(params.get("page") ?? "0", 10) || 0) * PAGE;
    // The pictures come one by one, when asked for: fifty in one answer would be 20 MB.
    let query = table.select("id, category, message, contact, context, status, created_at, has_screenshot", { count: "exact" }).order("created_at", { ascending: false });
    if (status) query = query.eq("status", status);
    if (category) query = query.eq("category", category);
    const { data, error, count } = await query.range(from, from + PAGE - 1);
    if (error && error.code !== "PGRST103") return refusal(error);
    return NextResponse.json({ items: (data ?? []) as FeedbackItem[], more: (count ?? 0) > from + PAGE, count: count ?? 0 }, PRIVATE);
  });
}

export async function PATCH(request: Request) {
  const refused = guardMutation(request, "admin-feedback-write", { perMinute: 60, maxBytes: 1_024 });
  if (refused) return refused;
  return safely(async () => {
    if (!isAdminUser(await member())) return forbidden();
    const body = (await request.json().catch(() => null)) as { id?: unknown; status?: unknown } | null;
    const status = FEEDBACK_STATUSES.find((s) => s === body?.status);
    if (typeof body?.id !== "string" || !UUID_RE.test(body.id) || !status) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    const { error } = await supabaseAdmin.from("site_feedback").update({ status, resolved_at: status === "resolved" ? new Date().toISOString() : null }).eq("id", body.id);
    return error ? refusal(error) : NextResponse.json({ ok: true });
  });
}

export async function DELETE(request: Request) {
  const refused = guardMutation(request, "admin-feedback-write", { perMinute: 60, maxBytes: 1_024 });
  if (refused) return refused;
  return safely(async () => {
    if (!isAdminUser(await member())) return forbidden();
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    const { error } = await supabaseAdmin.from("site_feedback").delete().eq("id", id);
    return error ? refusal(error) : NextResponse.json({ ok: true });
  });
}

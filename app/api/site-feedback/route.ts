import { randomUUID } from "node:crypto";
import { after, NextResponse } from "next/server";
import { guardMutation } from "@/lib/api-guard";
import { egyptTime } from "@/lib/errors/report";
import { idempotencyKey } from "@/lib/idempotency";
import { sendOwnerMail } from "@/lib/mailer";
import { notMigrated } from "@/lib/reviews";
import { cleanFeedback, FEEDBACK_LIMITS, feedbackRows, type SiteFeedback } from "@/lib/site-feedback";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const maxDuration = 20;

async function save(id: string, f: SiteFeedback): Promise<"saved" | "again" | "failed"> {
  try {
    // The account, when there is one, is enough to answer a member; visitors stay unknown.
    const { data } = await (await createClient()).auth.getUser();
    const { error } = await supabaseAdmin.from("site_feedback").insert({
      id,
      category: f.category,
      message: f.message,
      contact: f.contact || null,
      context: f.context,
      screenshot: f.screenshot,
      status: f.spam ? "spam" : "new",
      user_id: data.user?.id ?? null,
    });
    if (!error) return "saved";
    if (error.code === "23505") return "again"; // the offline queue sent it twice
    if (!notMigrated(error)) console.error("[site-feedback]", error.code, error.message);
  } catch (err) {
    console.error("[site-feedback]", err);
  }
  return "failed";
}

export async function POST(request: Request) {
  const refused = guardMutation(request, "site-feedback", { perMinute: 5, maxBytes: FEEDBACK_LIMITS.body });
  if (refused) return refused;
  const body = await request.text().catch(() => "");
  if (body.length > FEEDBACK_LIMITS.body) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  let feedback: SiteFeedback | null = null;
  try {
    feedback = cleanFeedback(JSON.parse(body));
  } catch {
    // not JSON: refused below
  }
  if (!feedback) return NextResponse.json({ error: "Invalid feedback" }, { status: 400 });

  const id = idempotencyKey(request) ?? randomUUID();
  const mail = () => sendOwnerMail({ subject: `[Abouna Faltaous] Feedback: ${feedback.category}`, rows: [...feedbackRows(feedback), ["Received", egyptTime()]], idempotencyKey: id });
  const saved = await save(id, feedback);
  if (saved !== "failed") {
    if (saved === "saved" && !feedback.spam) after(() => mail().catch(() => undefined));
    return NextResponse.json({ ok: true });
  }
  if (feedback.spam || (await mail()) === "sent") return NextResponse.json({ ok: true });
  return NextResponse.json({ error: "Feedback is unavailable right now", code: "mail_unavailable" }, { status: 503 });
}

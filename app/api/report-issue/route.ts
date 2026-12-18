import { NextResponse } from "next/server";
import { guardMutation } from "@/lib/api-guard";
import { cleanReport, egyptTime, reportRows, reportSubject } from "@/lib/errors/report";
import { idempotencyKey } from "@/lib/idempotency";
import { sendOwnerMail } from "@/lib/mailer";

// Node: SMTP needs sockets.
export const runtime = "nodejs";
export const maxDuration = 20;

export async function POST(request: Request) {
  const refused = guardMutation(request, "report-issue", { perMinute: 5, maxBytes: 8_192 });
  if (refused) return refused;
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > 8_192) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const report = cleanReport(body);
  if (!report) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const result = await sendOwnerMail({
    subject: reportSubject(report),
    rows: [...reportRows(report), ["Received", egyptTime()]],
    idempotencyKey: idempotencyKey(request) ?? undefined,
  });
  if (result === "sent") return NextResponse.json({ ok: true });
  // The platform log keeps the report (already cleaned) while the visitor's mail app sends it instead.
  console.warn("[report-issue]", result, JSON.stringify(report));
  return NextResponse.json({ error: "mail_unavailable", code: result }, { status: 503 });
}

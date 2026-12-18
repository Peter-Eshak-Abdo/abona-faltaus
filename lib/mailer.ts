// lib/mailer.ts — owner notifications by e-mail. SERVER ONLY (route handlers).
//
// Two ways, first one configured wins (see .env.example):
//   1. Resend over HTTPS:   RESEND_API_KEY  (+ MAIL_FROM once a domain is verified)
//   2. Any SMTP server:     SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS  (Gmail: an "app password")
// Never throws: the caller has already saved the visitor's data, a mail problem must not undo that.
import { ownerEmail } from "@/lib/contact";

export interface OwnerMail {
  subject: string;
  /** Label → value, shown as a table. Values are untrusted text. */
  rows: [label: string, value: string][];
  /** Same key ⇒ same message: a replay from the offline queue is delivered once. */
  idempotencyKey?: string;
  replyTo?: string;
}
export type MailResult = "sent" | "not_configured" | "failed";

const TIMEOUT_MS = 8_000;

export const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** One line, no control characters: header injection is impossible. */
export const headerText = (s: string, max = 160): string =>
  s
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

const EMAIL = /^[^\s@<>",;:]+@[^\s@<>",;:]+\.[^\s@<>",;:]+$/;

export function renderMail({ subject, rows }: Pick<OwnerMail, "subject" | "rows">): { html: string; text: string } {
  const cells = rows
    .map(
      ([k, v]) =>
        `<tr><th style="text-align:start;vertical-align:top;padding:8px 12px;border-bottom:1px solid #e7d0ae;white-space:nowrap">${escapeHtml(k)}</th><td dir="auto" style="padding:8px 12px;border-bottom:1px solid #e7d0ae;white-space:pre-wrap">${escapeHtml(v)}</td></tr>`,
    )
    .join("");
  return {
    html: `<!doctype html><html lang="ar" dir="rtl"><body style="font-family:Tahoma,Arial,sans-serif;color:#2b2118"><h2>${escapeHtml(subject)}</h2><table style="border-collapse:collapse;width:100%">${cells}</table></body></html>`,
    text: rows.map(([k, v]) => `${k}: ${v}`).join("\n"),
  };
}

export function mailConfigured(env: Record<string, string | undefined> = process.env): boolean {
  if (!env.NOTIFY_EMAIL && !env.NEXT_PUBLIC_GMAIL) return false;
  return Boolean(env.RESEND_API_KEY || (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS));
}

async function viaResend(to: string, subject: string, body: { html: string; text: string }, mail: OwnerMail): Promise<void> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      ...(mail.idempotencyKey && { "Idempotency-Key": mail.idempotencyKey }),
    },
    body: JSON.stringify({
      from: process.env.MAIL_FROM || "Abouna Faltaous <onboarding@resend.dev>",
      to: [to],
      subject,
      ...body,
      ...(mail.replyTo && EMAIL.test(mail.replyTo) && { reply_to: mail.replyTo }),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}`);
}

async function viaSmtp(to: string, subject: string, body: { html: string; text: string }, mail: OwnerMail): Promise<void> {
  const { createTransport } = await import("nodemailer");
  const port = Number(process.env.SMTP_PORT) || 465;
  const host = process.env.SMTP_HOST as string;
  const transport = createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
  try {
    await transport.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to,
      subject,
      ...body,
      ...(mail.replyTo && EMAIL.test(mail.replyTo) && { replyTo: mail.replyTo }),
      // Mail clients fold messages with one Message-ID into one, so a replay does not show twice.
      ...(mail.idempotencyKey && { messageId: `<${mail.idempotencyKey}@abona-faltaus>` }),
    });
  } finally {
    transport.close();
  }
}

export async function sendOwnerMail(mail: OwnerMail): Promise<MailResult> {
  if (!mailConfigured()) return "not_configured";
  const to = ownerEmail();
  const subject = headerText(mail.subject);
  const body = renderMail({ subject, rows: mail.rows });
  try {
    await (process.env.RESEND_API_KEY ? viaResend : viaSmtp)(to, subject, body, mail);
    return "sent";
  } catch (err) {
    console.error("[mailer] not sent:", err instanceof Error ? err.message : err);
    return "failed";
  }
}

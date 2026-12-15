// Exactly-once broadcast push for the cron routes (server only; call after verifyCronAuth).
//
// 1. Claim the slot key in `notification_sends` (primary key): a second call for the same key —
//    the other scheduler, a curl retry, a manual run — stops here with "duplicate".
// 2. Send through OneSignal with an `idempotency_key` derived from the same key (OneSignal drops a
//    repeated request for 30 days even if step 1 is unavailable) and a `web_push_topic`, so a device
//    replaces rather than stacks a repeated message.
// 3. A failed send releases the claim so the next scheduled retry can send.
// If the ledger table has not been created yet (the migration is applied by hand), sending still
// works and relies on step 2.
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { audienceFilters, type PushKind } from "./schedule";

const ONESIGNAL_URL = "https://onesignal.com/api/v1/notifications";
const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://abona-faltaus.vercel.app";
const MISSING_TABLE = new Set(["42P01", "PGRST205"]);

export type SendOutcome =
  | { status: "sent"; key: string; id?: string }
  | { status: "duplicate"; key: string }
  | { status: "failed"; key: string; httpStatus?: number }
  | { status: "not_configured"; key: string };

/** A UUID (v4 layout) derived from the key: the same key always gives the same idempotency key. */
export function idempotencyUuid(key: string): string {
  const h = createHash("sha256").update(`abona-faltaus:${key}`).digest("hex");
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

type Claim = "claimed" | "duplicate" | "unavailable";

async function claim(key: string, kind: PushKind): Promise<Claim> {
  try {
    const { error } = await supabaseAdmin.from("notification_sends").insert({ key, kind, status: "sending" });
    if (!error) return "claimed";
    if (error.code === "23505") return "duplicate";
    if (MISSING_TABLE.has(error.code ?? "")) console.warn("[push] notification_sends is missing: apply supabase/migrations/20261215020000_notification_dedupe.sql");
    else console.error("[push] ledger claim failed", error.code);
    return "unavailable";
  } catch (err) {
    console.error("[push] ledger unavailable", err instanceof Error ? err.message : err);
    return "unavailable";
  }
}

async function settle(key: string, ok: boolean, onesignalId?: string): Promise<void> {
  try {
    if (ok) await supabaseAdmin.from("notification_sends").update({ status: "sent", onesignal_id: onesignalId ?? null, sent_at: new Date().toISOString() }).eq("key", key);
    else await supabaseAdmin.from("notification_sends").delete().eq("key", key);
  } catch {
    // the ledger row stays "sending"; a stale claim only blocks this one slot
  }
}

export interface Broadcast {
  kind: PushKind;
  key: string;
  title: string;
  body: string;
  /** Path on this site, e.g. "/daily-verse". */
  path?: string;
  buttons?: Array<{ id: string; text: string; path: string }>;
  /** Admin-only notifications use their own audience. */
  audience?: Record<string, unknown>;
}

export async function sendBroadcastOnce(b: Broadcast): Promise<SendOutcome> {
  const appId = process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID;
  const apiKey = process.env.ONESIGNAL_REST_API_KEY;
  if (!appId || !apiKey) return { status: "not_configured", key: b.key };

  const claimed = await claim(b.key, b.kind);
  if (claimed === "duplicate") return { status: "duplicate", key: b.key };

  const filters = audienceFilters(b.kind);
  const payload: Record<string, unknown> = {
    app_id: appId,
    idempotency_key: idempotencyUuid(b.key),
    web_push_topic: b.key.replace(/[^a-zA-Z0-9-]/g, "-").slice(0, 32),
    headings: { ar: b.title, en: b.title },
    contents: { ar: b.body, en: b.body },
    url: new URL(b.path ?? "/", SITE).href,
    chrome_web_icon: new URL("/images/icons/android-chrome-192x192.png", SITE).href,
    name: b.key,
    ...(b.audience ?? (filters ? { filters } : { included_segments: ["Total Subscriptions"] })),
  };
  if (b.buttons?.length) {
    payload.web_buttons = b.buttons.map((x) => ({ id: x.id, text: x.text, url: new URL(x.path, SITE).href }));
  }

  try {
    const res = await fetch(ONESIGNAL_URL, {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
      headers: { "Content-Type": "application/json; charset=utf-8", Authorization: `Basic ${apiKey}` },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; errors?: unknown };
    if (!res.ok) {
      console.error("[push] OneSignal responded", res.status, JSON.stringify(data.errors ?? "").slice(0, 300));
      if (claimed === "claimed") await settle(b.key, false);
      return { status: "failed", key: b.key, httpStatus: res.status };
    }
    if (claimed === "claimed") await settle(b.key, true, data.id);
    return { status: "sent", key: b.key, id: data.id };
  } catch (err) {
    console.error("[push] OneSignal request failed", err instanceof Error ? err.message : err);
    if (claimed === "claimed") await settle(b.key, false);
    return { status: "failed", key: b.key };
  }
}

/** JSON body + HTTP status for a cron route (no error text). */
export function outcomeResponse(o: SendOutcome): { body: Record<string, unknown>; status: number } {
  switch (o.status) {
    case "sent":
      return { body: { success: true, key: o.key, id: o.id }, status: 200 };
    case "duplicate":
      return { body: { success: true, skipped: "already sent for this slot", key: o.key }, status: 200 };
    case "not_configured":
      return { body: { error: "Push is not configured" }, status: 503 };
    default:
      return { body: { error: "Failed to send" }, status: 502 };
  }
}

import { NextResponse } from "next/server";
import { guardMutation, UUID_RE } from "@/lib/api-guard";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const PLATFORMS = new Set(["ios", "android", "desktop", "other"]);

/**
 * Registers this device's OneSignal subscription: one row per device, one device per subscription.
 * The device id is a random UUID kept in the browser (a capability: only that browser knows it); the
 * user id comes only from the signed-in session, never from the body.
 */
export async function POST(request: Request) {
  const blocked = guardMutation(request, "push-subscription", { perMinute: 10, maxBytes: 1024 });
  if (blocked) return blocked;

  let body: { deviceId?: unknown; subscriptionId?: unknown; platform?: unknown; standalone?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const deviceId = typeof body.deviceId === "string" ? body.deviceId.trim().toLowerCase() : "";
  const subscriptionId = typeof body.subscriptionId === "string" ? body.subscriptionId.trim().toLowerCase() : "";
  if (!UUID_RE.test(deviceId) || !UUID_RE.test(subscriptionId)) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const platform = typeof body.platform === "string" && PLATFORMS.has(body.platform) ? body.platform : "other";
  const standalone = body.standalone === true;

  let userId: string | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    userId = null;
  }

  try {
    // The same subscription seen under another device id (storage was cleared): keep only this one.
    const { data: removed } = await supabaseAdmin
      .from("push_subscriptions")
      .delete()
      .eq("subscription_id", subscriptionId)
      .neq("device_id", deviceId)
      .select("device_id");
    const { error } = await supabaseAdmin
      .from("push_subscriptions")
      .upsert(
        { device_id: deviceId, subscription_id: subscriptionId, user_id: userId, platform, standalone, last_seen_at: new Date().toISOString() },
        { onConflict: "device_id" },
      );
    if (error) {
      console.error("[push/subscription] upsert failed", error.code);
      return NextResponse.json({ ok: false }, { status: error.code === "42P01" || error.code === "PGRST205" ? 503 : 500 });
    }
    return NextResponse.json({ ok: true, replaced: removed?.length ?? 0 });
  } catch (err) {
    console.error("[push/subscription]", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

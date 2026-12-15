export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { verifyCronAuth } from "@/lib/api-guard";
import { egyptIsoDate } from "@/lib/egypt-date";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { sendKey } from "@/lib/notifications/schedule";
import { outcomeResponse, sendBroadcastOnce } from "@/lib/notifications/send";

/** Fathers' quote notification: one per slot, the next unused quote (pool resets when exhausted). */
export async function GET(request: Request) {
  const denied = verifyCronAuth(request);
  if (denied) return denied;

  try {
    const pick = () =>
      supabaseAdmin.from("fathers_quotes").select("id, author, quote").is("used_date", null).order("id").limit(1).maybeSingle();
    let { data: quote } = await pick();
    if (!quote) {
      // Every quote was used: start the cycle again.
      await supabaseAdmin.from("fathers_quotes").update({ used_date: null }).gte("id", 1);
      ({ data: quote } = await pick());
    }
    if (!quote) return NextResponse.json({ error: "No quotes" }, { status: 500 });

    const outcome = await sendBroadcastOnce({
      kind: "quote",
      key: sendKey("quote"),
      title: "قول اليوم من الآباء",
      body: `☦️ ${quote.quote}\n👤 ${quote.author}`,
      path: "/",
    });
    // Marked with the service-role client (the anon client could not write it, so the same quote went
    // out again on every run).
    if (outcome.status === "sent") await supabaseAdmin.from("fathers_quotes").update({ used_date: egyptIsoDate() }).eq("id", quote.id);
    const { body, status } = outcomeResponse(outcome);
    return NextResponse.json(body, { status });
  } catch (error) {
    console.error("daily-quote:", error);
    return NextResponse.json({ error: "حدث خطأ غير متوقع" }, { status: 500 });
  }
}

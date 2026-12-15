import { NextResponse } from "next/server";
import { verifyCronAuth } from "@/lib/api-guard";
import { tomorrowsOccasion } from "@/lib/notifications/occasion";
import { sendKey } from "@/lib/notifications/schedule";
import { outcomeResponse, sendBroadcastOnce } from "@/lib/notifications/send";

/** The evening before a feast or the first day of a fast, for those who switched it on. Quiet on other days. */
export async function GET(request: Request) {
  const denied = verifyCronAuth(request);
  if (denied) return denied;

  const message = tomorrowsOccasion();
  if (!message) return NextResponse.json({ success: true, skipped: "no feast or fast starts tomorrow" });
  const { body, status } = outcomeResponse(await sendBroadcastOnce({ kind: "occasion", key: sendKey("occasion"), ...message, path: "/calendar" }));
  return NextResponse.json(body, { status });
}

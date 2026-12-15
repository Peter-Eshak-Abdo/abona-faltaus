import { NextResponse } from "next/server";
import { verifyCronAuth } from "@/lib/api-guard";
import { cairoSlot, sendKey } from "@/lib/notifications/schedule";
import { outcomeResponse, sendBroadcastOnce } from "@/lib/notifications/send";

/** Prayer reminder, morning (first hour) and evening (compline), for those who switched it on. Once per slot. */
export async function GET(request: Request) {
  const denied = verifyCronAuth(request);
  if (denied) return denied;

  const message =
    cairoSlot().slot === "morning"
      ? { title: "صلاة باكر", body: "ابدأ يومك مع ربنا بصلاة باكر من الأجبية." }
      : { title: "صلاة النوم", body: "اختم يومك بالشكر وصلاة النوم من الأجبية." };
  const { body, status } = outcomeResponse(await sendBroadcastOnce({ kind: "agpeya", key: sendKey("agpeya"), ...message, path: "/agpeya" }));
  return NextResponse.json(body, { status });
}

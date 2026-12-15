import { NextResponse } from "next/server";
import { verifyCronAuth } from "@/lib/api-guard";
import { egyptDateParts } from "@/lib/egypt-date";
import { sendKey } from "@/lib/notifications/schedule";
import { outcomeResponse, sendBroadcastOnce } from "@/lib/notifications/send";

/** Mass reminder: the evening before ("prepare"), or the morning of the liturgy. Once per slot. */
export async function GET(request: Request) {
  const denied = verifyCronAuth(request);
  if (denied) return denied;

  const evening = egyptDateParts().hour >= 12;
  const message = evening
    ? { title: "استعداد للقداس", body: "ينبغي لنا أن نستعد للتناول بالصوم والتوبة.. نلتقي في القداس غداً ✨" }
    : { title: "صباح البركة", body: "يوم جديد مع المسيح.. حان وقت الذهاب للقداس والتناول من الأسرار المقدسة 🍞🍷" };

  const outcome = await sendBroadcastOnce({ kind: "mass", key: sendKey("mass"), ...message, path: "/liturgies" });
  const { body, status } = outcomeResponse(outcome);
  return NextResponse.json(body, { status });
}

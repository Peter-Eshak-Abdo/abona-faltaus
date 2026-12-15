import { NextResponse } from "next/server";
import { verifyCronAuth } from "@/lib/api-guard";
import { egyptDateParts } from "@/lib/egypt-date";
import { sendKey } from "@/lib/notifications/schedule";
import { outcomeResponse, sendBroadcastOnce } from "@/lib/notifications/send";

const MESSAGES = [
  "«يا ابني اعطني قلبك».. لا تنسَ موعدك مع أب اعترافك هذا الشهر لتجديد قلبك.",
  "الاعتراف هو غسل للنفس.. حدد موعداً مع أب اعترافك لتنال الحل والراحة.",
  "فرصة جديدة للبداية.. لا تؤجل اعترافك الدوري، مسيحنا ينتظرك.",
];

/** Confession reminder, at most once a day; the text rotates by date (a retry sends the same text). */
export async function GET(request: Request) {
  const denied = verifyCronAuth(request);
  if (denied) return denied;

  const { day, month } = egyptDateParts();
  const outcome = await sendBroadcastOnce({
    kind: "confession",
    key: sendKey("confession"),
    title: "تذكير بالاعتراف",
    body: MESSAGES[(day + month) % MESSAGES.length],
    path: "/",
  });
  const { body, status } = outcomeResponse(outcome);
  return NextResponse.json(body, { status });
}

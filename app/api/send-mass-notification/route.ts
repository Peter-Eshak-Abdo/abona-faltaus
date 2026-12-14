import { NextResponse } from "next/server";
import { verifyCronAuth } from "@/lib/api-guard";

export async function GET(request: Request) {
  const denied = verifyCronAuth(request);
  if (denied) return denied;

  const hour = new Date().getUTCHours() + 2; // لتوقيت مصر

  const message =
    hour > 12
      ? {
          title: "استعداد للقداس",
          body: "ينبغي لنا أن نستعد للتناول بالصوم والتوبة.. نلتقي في القداس غداً ✨",
        }
      : {
          title: "صباح البركة",
          body: "يوم جديد مع المسيح.. حان وقت الذهاب للقداس والتناول من الأسرار المقدسة 🍞🍷",
        };

  try {
    const response = await fetch("https://onesignal.com/api/v1/notifications", {
      signal: AbortSignal.timeout(20_000),
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Authorization: `Basic ${process.env.ONESIGNAL_REST_API_KEY}`,
      },
      body: JSON.stringify({
        app_id: process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID,
        included_segments: ["All"], 
        headings: { en: message.title, ar: message.title },
        contents: { en: message.body, ar: message.body },
      }),
    });

    // Previously the OneSignal response was ignored and the cron reported success regardless.
    if (!response.ok) {
      console.error("send-mass-notification: OneSignal responded", response.status, await response.text().catch(() => ""));
      return NextResponse.json({ error: "Failed to send" }, { status: 502 });
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to send" }, { status: 500 });
  }
}

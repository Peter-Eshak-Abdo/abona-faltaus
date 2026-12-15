import { NextResponse } from "next/server";
import { verifyCronAuth } from "@/lib/api-guard";

export async function GET(request: Request) {
  const denied = verifyCronAuth(request);
  if (denied) return denied;

  const confessionMessages = [
    "«يا ابني اعطني قلبك».. لا تنسَ موعدك مع أب اعترافك هذا الشهر لتجديد قلبك.",
    "الاعتراف هو غسل للنفس.. حدد موعداً مع أب اعترافك لتنال الحل والراحة.",
    "فرصة جديدة للبداية.. لا تؤجل اعترافك الدوري، مسيحنا ينتظرك.",
  ];

  const randomMessage =
    confessionMessages[Math.floor(Math.random() * confessionMessages.length)];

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
        headings: { en: "تذكير بالاعتراف", ar: "تذكير بالاعتراف" },
        contents: { en: randomMessage, ar: randomMessage },
      }),
    });

    if (!response.ok) {
      console.error("send-confession-notification: OneSignal responded", response.status);
      return NextResponse.json({ error: "Failed to send confession notification" }, { status: 502 });
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to send confession notification" }, { status: 500 });
  }
}

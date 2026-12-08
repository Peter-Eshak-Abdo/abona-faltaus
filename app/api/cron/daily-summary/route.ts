import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { NextResponse } from "next/server";
import { verifyCronAuth } from "@/lib/api-guard";
import { sendAdminNotification } from "@/lib/onesignal";

export async function GET(request: Request) {
  // التأكد من وجود الـ Secret Key في الـ Headers
  const denied = verifyCronAuth(request);
  if (denied) return denied;

  // Cron has no user session: the cookie-bound anon client is blocked by RLS on
  // `feedback` and would always report 0 rows, so read with the service-role client.
  const supabase = supabaseAdmin;
  const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  try {
    // جلب التقييمات الجديدة
    const { data: reviews, error } = await supabase
      .from("feedback")
      .select("id")
      .gt("created_at", last24Hours);

    if (error) throw error;

    if (reviews && reviews.length > 0) {
      // Admin-only summary: previously broadcast to included_segments ["All"], so every
      // subscriber got "you have N unanswered reviews".
      await sendAdminNotification({
        title: "تقييمات جديدة",
        message: `لديك ${reviews.length} تقييمات جديدة لم يتم الرد عليها.`,
        url: "/admin/reviews",
      });
      return NextResponse.json({ sent: true, count: reviews.length });
    }

    return NextResponse.json({ sent: false, message: "No new reviews" });
  } catch (err) {
    console.error("[cron/daily-summary]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

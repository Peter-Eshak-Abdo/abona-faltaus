import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { FeedbackInputSchema } from "@/lib/security-validation";
import { sendAdminNotification } from "@/lib/onesignal";
import { UUID_RE, guardMutation } from "@/lib/api-guard";
import { isAdminUser } from "@/lib/api-helpers";
import { projectFeedbackForViewer, type FeedbackRow } from "@/lib/feedback-privacy";

// جلب التقييمات
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAdmin = isAdminUser(user);

  let query = supabase
    .from("feedback")
    .select("*") // columns are projected through an allow-list below (schema-agnostic)
    .order("id", { ascending: false })
    .limit(500);

  if (isAdmin) {
    // Admin sees all feedback
  } else if (user && UUID_RE.test(user.id)) {
    query = query.or(`user_id.eq.${user.id},is_public.eq.true`);
  } else {
    query = query.eq("is_public", true);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Feedback query error:", error.message);
    return NextResponse.json({ error: "Failed to load feedback" }, { status: 500 });
  }

  const rows = (data || []) as unknown as FeedbackRow[];
  const safe = rows.map((r) => projectFeedbackForViewer(r, { isAdmin, userId: user?.id ?? null }));
  return NextResponse.json(safe);
}

// إرسال تقييم جديد
export async function POST(request: Request) {
  const blocked = guardMutation(request, "feedback-write", { perMinute: 5, maxBytes: 16384 });
  if (blocked) return blocked;
  // 1. Rate Limiting: Max 5 submissions per minute per IP
  const ip = getClientIp(request);
  const rateLimit = checkRateLimit(`feedback_post_${ip}`, { limit: 5, windowMs: 60 * 1000 });
  if (!rateLimit.success) {
    return rateLimitResponse(rateLimit.resetTime);
  }

  // 2. Input validation & sanitization via Zod
  const rawBody = await request.json().catch(() => null);
  const validation = FeedbackInputSchema.safeParse(rawBody);
  if (!validation.success) {
    return NextResponse.json(
      { error: "البيانات المدخلة غير صحيحة", details: validation.error.format() },
      { status: 400 }
    );
  }

  const { name, email, feedback, rating, is_public } = validation.data;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  try {
    const row = {
      name: name || user?.user_metadata?.full_name || null,
      email: email || user?.email || null,
      feedback_text: feedback,
      rating: rating,
      is_public: is_public,
      user_id: user?.id || null,
    };
    let { data, error } = await supabase.from("feedback").insert([row]).select().single();

    // Older databases may not have the optional `name` column yet (PostgREST: PGRST204 / 42703).
    // Degrade gracefully instead of rejecting the user's review.
    if (error && (error.code === "PGRST204" || error.code === "42703") && /name/i.test(error.message)) {
      const { name: _dropped, ...withoutName } = row;
      void _dropped;
      ({ data, error } = await supabase.from("feedback").insert([withoutName]).select().single());
    }

    if (error) throw error;

    // 3. تنبيه المسؤول فوراً (OneSignal)
    const senderName = name || user?.user_metadata?.full_name || email || "مستخدم في الموقع";
    try {
      await sendAdminNotification({
        title: `تقييم جديد (${rating}/10) ⭐ من ${senderName}`,
        message: feedback.length > 100 ? `${feedback.substring(0, 100)}...` : feedback,
        url: "/admin/reviews",
      });
    } catch (pushErr) {
      console.warn("Could not send admin push notification:", pushErr);
    }

    return NextResponse.json({ message: "تم بنجاح", data }, { status: 200 });
  } catch (error: unknown) {
    console.error("Feedback insert failed:", error);
    return NextResponse.json({ error: "تعذر حفظ التقييم، حاول لاحقاً" }, { status: 500 });
  }
}

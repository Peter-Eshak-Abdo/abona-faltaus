import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { REVIEW_COLUMNS, REVIEW_STARS, type ReviewRow } from "@/lib/reviews";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdmin, withErrorHandling } from "@/lib/api-helpers";

export async function GET() {
  return withErrorHandling(async () => {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // التحقق من صلاحية الأدمن
    requireAdmin(user);

    const { data, error } = await supabase
      .from("feedback")
      .select("*")
      .order("id", { ascending: false })
      .limit(1000);

    if (error) {
      throw new Error(error.message);
    }

    // Community reviews (1 to 5 stars) first. The service role is used after the admin check: hidden ones are listed too.
    const { data: reviews, error: reviewsError } = await supabaseAdmin.from("reviews").select(`${REVIEW_COLUMNS},status`).order("updated_at", { ascending: false }).limit(1000);
    if (reviewsError) console.warn("[admin/feedback] reviews:", reviewsError.code);
    const community = ((reviews ?? []) as (ReviewRow & { status: string })[]).map((r) => ({
      id: r.id,
      user_id: r.user_id,
      name: r.display_name,
      email: null,
      rating: r.rating,
      out_of: REVIEW_STARS,
      feedback_text: r.comment,
      admin_reply: r.admin_reply,
      is_public: r.status === "approved",
      created_at: r.updated_at,
      source: "reviews",
    }));
    return NextResponse.json([...community, ...(data ?? [])]);
  });
}

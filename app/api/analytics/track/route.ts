import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { withErrorHandling, apiError } from "@/lib/api-helpers";
import { guardRateLimit, guardBodySize, guardSameOrigin } from "@/lib/api-guard";

const TrackSchema = z.object({
  contentType: z.string().trim().min(1).max(40).regex(/^[a-z0-9_.:-]+$/i),
  contentId: z.string().trim().max(120).optional().nullable(),
});

// Records a content view. Public endpoint => ANON key only (never the service role),
// strictly validated, rate limited, and the user id is never taken from the body.
export async function POST(req: NextRequest) {
  return withErrorHandling(async () => {
    const crossSite = guardSameOrigin(req);
    if (crossSite) return crossSite;
    const limited = guardRateLimit(req, "analytics", 60);
    if (limited) return limited;
    const tooLarge = guardBodySize(req, 2048);
    if (tooLarge) return tooLarge;

    const parsed = TrackSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return apiError("Invalid request body", 400);

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseKey) return apiError("Server configuration error", 500);

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error } = await supabase.from("content_views").insert({
      content_type: parsed.data.contentType,
      content_id: parsed.data.contentId || null,
      user_id: null,
    });

    if (error) {
      console.error("Error inserting content view:", error.message);
      return apiError("Failed to record analytics event", 500);
    }
    return NextResponse.json({ success: true });
  });
}

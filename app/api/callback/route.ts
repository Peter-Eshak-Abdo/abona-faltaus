import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/api-guard";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  // Only same-site relative paths are honoured (blocks //evil.com, @evil.com and backslash tricks).
  const next = safeRedirectPath(searchParams.get("next"), "/");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      // Always redirect to our own origin. The previous implementation interpolated the
      // attacker-controllable x-forwarded-host header into the Location, which allowed
      // host-header based open redirects.
      return NextResponse.redirect(new URL(next, origin));
    }

    console.error("Auth code exchange failed:", error.message);
    // Never reflect provider error text into the URL.
    return NextResponse.redirect(new URL("/auth/login?error=auth-code-error", origin));
  }

  return NextResponse.redirect(new URL("/auth/login?error=no-code", origin));
}

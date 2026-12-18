import { NextResponse } from "next/server";
import { safeRedirectPath } from "@/lib/api-guard";
import { errorParam, returnedError } from "@/lib/auth/oauth";
import { classifyError, type ErrorCode } from "@/lib/errors/error-catalog";
import { createClient } from "@/lib/supabase/server";

const EMAIL_LINKS = ["signup", "invite", "magiclink", "recovery", "email_change", "email"] as const;
type EmailLink = (typeof EMAIL_LINKS)[number];

/**
 * Where Google, GitHub and the e-mail links come back (/api/callback and /auth/callback). Always ends on our own
 * origin (never x-forwarded-host), and never puts the provider's text in the address: only our own error word.
 */
export async function handleAuthCallback(request: Request): Promise<NextResponse> {
  const { searchParams, origin } = new URL(request.url);
  const next = safeRedirectPath(searchParams.get("next"), "/");
  const fail = (code: ErrorCode) => NextResponse.redirect(new URL(`/auth/signin?error=${errorParam(code)}`, origin));

  const refused = returnedError(searchParams);
  if (refused) {
    console.warn("[auth callback] provider returned", refused);
    return fail(refused);
  }

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  if (!code && !tokenHash) return fail("auth.oauth_failed");
  try {
    const supabase = await createClient();
    const { error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({ type: (EMAIL_LINKS as readonly (string | null)[]).includes(type) ? (type as EmailLink) : "email", token_hash: tokenHash as string });
    if (!error) return NextResponse.redirect(new URL(type === "recovery" ? "/auth/reset-password" : next, origin));
    console.error("Auth code exchange failed:", error.code ?? error.status);
    return fail(classifyError(error, "oauth", true));
  } catch (err) {
    console.error("Auth callback crashed:", err instanceof Error ? err.name : "unknown");
    return fail("auth.oauth_failed");
  }
}

import { NextResponse } from "next/server";

export function apiError(message: string, status = 500) {
  console.error(`[API Error ${status}]:`, message);
  return NextResponse.json({ error: message }, { status });
}

export function requireAuth(user: unknown) {
  if (!user) throw new Error("UNAUTHORIZED");
}

type UserLike = { email?: string | null; email_confirmed_at?: string | null } | null | undefined;

/**
 * Admin == the Supabase user whose *confirmed* e-mail equals NEXT_PUBLIC_GMAIL.
 * Fails closed when the variable is unset. IMPORTANT: keep "Confirm email" enabled in
 * Supabase Auth, otherwise anybody could sign up with the admin address.
 */
export function isAdminUser(user: UserLike): boolean {
  const adminEmail = (process.env.NEXT_PUBLIC_GMAIL ?? "").toLowerCase().trim();
  if (!adminEmail || !user?.email) return false;
  if (!user.email_confirmed_at) return false;
  return user.email.toLowerCase().trim() === adminEmail;
}

export function requireAdmin(user: UserLike) {
  if (!isAdminUser(user)) throw new Error("FORBIDDEN");
}

// Wrapper لكل API Route لمعالجة الأخطاء الموحدة
export async function withErrorHandling(
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  try {
    return await handler();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "";
    if (message === "UNAUTHORIZED") return apiError("Unauthorized", 401);
    if (message === "FORBIDDEN") return apiError("Forbidden", 403);
    if (message === "NOT_FOUND") return apiError("Not Found", 404);
    // Do not leak internal error text (SQL, stack hints) to clients.
    console.error("[API] unhandled error:", err);
    return apiError("Internal Server Error", 500);
  }
}

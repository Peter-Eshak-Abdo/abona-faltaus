import type { SupabaseClient } from "@supabase/supabase-js";
import { classifyError, type ErrorCode } from "@/lib/errors/error-catalog";
import { normalizeEmail } from "@/lib/normalize-input";

export type SignUpResult = { status: "signed_in" } | { status: "confirm" } | { status: "error"; code: ErrorCode };

/** Creates the account and says what happened in words the screen can act on. Never throws. */
export async function signUp(auth: Pick<SupabaseClient["auth"], "signUp">, { name, email, password }: { name: string; email: string; password: string }): Promise<SignUpResult> {
  try {
    const { data, error } = await auth.signUp({
      email: normalizeEmail(email),
      password,
      options: { data: { full_name: name.trim().slice(0, 120) } },
    });
    if (error) return { status: "error", code: classifyError(error, "signup") };
    // With e-mail confirmation on, Supabase hides that an address is taken: a user without identities, and no error.
    if (data.user && !data.session && data.user.identities?.length === 0) return { status: "error", code: "auth.email_exists" };
    return { status: data.session ? "signed_in" : "confirm" };
  } catch (err) {
    return { status: "error", code: classifyError(err, "signup") };
  }
}

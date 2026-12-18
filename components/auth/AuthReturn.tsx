"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import { errorParam, returnedError } from "@/lib/auth/oauth";

/**
 * When the address to return to is not on Supabase's allow-list, or an e-mail link has expired, Supabase sends the
 * visitor to the home page with the error in the address (often after the #). Show it on the sign-in page instead.
 */
export default function AuthReturn() {
  const router = useRouter();
  useEffect(() => {
    const { hash, search } = window.location;
    const params = new URLSearchParams(hash.includes("error") ? hash.slice(1) : search);
    if (!params.has("error_description") && !params.has("error_code")) return;
    const code = returnedError(params);
    if (code) router.replace(`/auth/signin?error=${errorParam(code)}`);
  }, [router]);
  return null;
}

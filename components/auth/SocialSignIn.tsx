"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OAuthProvider } from "@/lib/auth/oauth";
import { classifyError, type ErrorCode } from "@/lib/errors/error-catalog";
import { supabase } from "@/lib/supabase";

const GOOGLE = (
  <svg aria-hidden className="size-5" viewBox="0 0 24 24">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
  </svg>
);

/** Asks our server whether the provider accepts this site. Anything but a clear "no" lets the visitor go on. */
async function usable(provider: OAuthProvider): Promise<boolean> {
  try {
    const res = await fetch(`/api/auth/oauth-check?provider=${provider}`, { signal: AbortSignal.timeout(9_000) });
    return !res.ok || ((await res.json()) as { ok?: boolean }).ok !== false;
  } catch {
    return true;
  }
}

export default function SocialSignIn({ onError }: { onError: (code: ErrorCode) => void }) {
  const t = useTranslations("Auth");
  const [busy, setBusy] = useState<OAuthProvider | null>(null);

  async function start(provider: OAuthProvider) {
    if (!navigator.onLine) return onError("network.offline");
    setBusy(provider);
    try {
      if (!(await usable(provider))) return onError("auth.oauth_misconfigured");
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/api/callback`,
          ...(provider === "google" && { queryParams: { access_type: "offline", prompt: "consent" } }),
        },
      });
      if (error) onError(classifyError(error, "oauth"));
      // Otherwise the browser is on its way to the provider.
    } catch (err) {
      onError(classifyError(err, "oauth"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-2">
      <Button type="button" variant="outline" size="lg" className="w-full" disabled={busy !== null} onClick={() => void start("google")}>
        {busy === "google" ? <Loader2 aria-hidden className="size-5 animate-spin" /> : GOOGLE}
        {t("continueGoogle")}
      </Button>
      <Button type="button" variant="outline" size="lg" className="w-full" disabled={busy !== null} onClick={() => void start("github")}>
        {busy === "github" && <Loader2 aria-hidden className="size-5 animate-spin" />}
        {t("continueGithub")}
      </Button>
    </div>
  );
}

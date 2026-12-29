"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import AuthShell from "@/components/auth/AuthShell";
import EmailField from "@/components/auth/EmailField";
import PasswordField from "@/components/auth/PasswordField";
import SocialSignIn from "@/components/auth/SocialSignIn";
import ActionableErrorCard from "@/components/errors/ActionableErrorCard";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { returnedError } from "@/lib/auth/oauth";
import { authCooldownSeconds, clearAuthFailures, cooldownMessage, recordAuthFailure } from "@/lib/auth-throttle";
import { classifyError, type ErrorCode } from "@/lib/errors/error-catalog";
import { normalizeEmail } from "@/lib/normalize-input";
import { supabase } from "@/lib/supabase";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { useIsClient } from "@/lib/use-stored-state";

/** The page that asked for the account (`?next=/community`), or the profile. */
const afterSignIn = () => safeRedirectPath(new URLSearchParams(window.location.search).get("next"), "/auth/profile");

export default function SignInPage() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const router = useRouter();
  const emailRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [failure, setFailure] = useState<{ code: ErrorCode | null; hint?: string }>();
  const [loading, setLoading] = useState(false);
  // What the provider or an e-mail link reported (/auth/signin?error=…), until the visitor tries something else.
  const isClient = useIsClient();
  const returned = isClient ? returnedError(new URLSearchParams(window.location.search)) : null;
  const shown = failure ? failure.code : returned;

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) router.push(afterSignIn());
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  async function signIn() {
    const wait = authCooldownSeconds("login");
    if (wait > 0) return setFailure({ code: "auth.rate_limited", hint: cooldownMessage(wait, locale) });
    setLoading(true);
    setFailure({ code: null });
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
      if (error) throw error;
      clearAuthFailures("login");
      router.replace(afterSignIn());
    } catch (err) {
      const code = classifyError(err, "signin");
      // Only wrong guesses slow the form down, not a broken connection.
      const locked = code.startsWith("auth.") ? recordAuthFailure("login") : 0;
      setFailure({ code, hint: locked ? cooldownMessage(locked, locale) : undefined });
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title={t("signInTitle")}>
      {shown && (
        <ActionableErrorCard
          compact
          key={shown}
          code={shown}
          hint={failure?.hint}
          onRetry={email && password ? () => void signIn() : undefined}
          onEmailSignIn={() => emailRef.current?.focus()}
          component="auth/signin"
          doing="sign in"
        />
      )}
      <form
        className="space-y-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void signIn();
        }}
      >
        <EmailField value={email} onChange={setEmail} inputRef={emailRef} />
        <PasswordField
          label={t("password")}
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          aside={
            <Link href="/auth/forgot-password" className="py-2 text-sm font-semibold text-primary-readable hover:underline">
              {t("forgotLink")}
            </Link>
          }
        />
        <Button type="submit" size="lg" className="w-full" disabled={loading}>
          {loading && <Loader2 aria-hidden className="size-5 animate-spin" />}
          {loading ? t("signingIn") : t("signInButton")}
        </Button>
      </form>

      <p className="flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">{t("or")}</p>
      <SocialSignIn onError={(code) => setFailure({ code })} />

      <p className="border-t border-border pt-4 text-center text-base font-medium text-muted-foreground">
        {t("noAccount")}{" "}
        <Link href="/auth/signup" className="font-bold text-primary-readable hover:underline">
          {t("createAccountLink")}
        </Link>
      </p>
    </AuthShell>
  );
}

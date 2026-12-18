"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, MailCheck, User } from "lucide-react";
import AuthShell from "@/components/auth/AuthShell";
import EmailField from "@/components/auth/EmailField";
import PasswordField from "@/components/auth/PasswordField";
import PasswordRules from "@/components/auth/PasswordRules";
import ActionableErrorCard from "@/components/errors/ActionableErrorCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, useRouter } from "@/i18n/navigation";
import { emailValid, passwordValid } from "@/lib/auth/password-policy";
import { signUp } from "@/lib/auth/sign-up";
import { authCooldownSeconds, cooldownMessage, recordAuthFailure } from "@/lib/auth-throttle";
import type { ErrorCode } from "@/lib/errors/error-catalog";
import { normalizeEmail } from "@/lib/normalize-input";
import { supabase } from "@/lib/supabase";

export default function SignUpPage() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const router = useRouter();
  const nameId = useId();
  const rulesId = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [failure, setFailure] = useState<{ code: ErrorCode; hint?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmSent, setConfirmSent] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) router.push("/auth/profile");
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  async function submit() {
    if (!emailValid(normalizeEmail(email))) return setFailure({ code: "auth.invalid_email" });
    if (!passwordValid(password)) return setFailure({ code: "auth.weak_password" });
    const wait = authCooldownSeconds("signup");
    if (wait > 0) return setFailure({ code: "auth.rate_limited", hint: cooldownMessage(wait, locale) });

    setLoading(true);
    setFailure(null);
    const result = await signUp(supabase.auth, { name, email, password });
    setLoading(false);
    if (result.status === "confirm") return setConfirmSent(true);
    if (result.status === "error") {
      // Correcting the form is not an attack: only refusals that cost the server something count.
      if (result.code === "auth.signup_failed" || result.code === "auth.rate_limited") recordAuthFailure("signup");
      setFailure({ code: result.code });
    }
    // "signed_in": the listener above opens the profile.
  }

  if (confirmSent)
    return (
      <AuthShell title={t("signUpTitle")} backHref="/auth/signin">
        <div role="status" data-testid="confirm-email" className="grid justify-items-center gap-3 py-4 text-center">
          <MailCheck aria-hidden className="size-12 text-success" />
          <h2 className="text-lg font-bold">{t("confirmTitle")}</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{t("confirmBody", { email: normalizeEmail(email) })}</p>
          <Button asChild>
            <Link href="/auth/signin">{t("signInLink")}</Link>
          </Button>
        </div>
      </AuthShell>
    );

  return (
    <AuthShell title={t("signUpTitle")}>
      {failure && (
        <ActionableErrorCard compact key={failure.code} code={failure.code} hint={failure.hint} onRetry={() => void submit()} component="auth/signup" doing="create account" />
      )}
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor={nameId} className="text-sm font-semibold text-foreground">
            {t("name")}
          </Label>
          <div className="relative">
            <User aria-hidden className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id={nameId}
              autoComplete="name"
              maxLength={120}
              placeholder={t("namePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-xl border-border bg-muted ps-12 text-base text-foreground"
            />
          </div>
        </div>
        <EmailField value={email} onChange={setEmail} />
        <PasswordField label={t("password")} value={password} onChange={setPassword} autoComplete="new-password" describedBy={rulesId} />
        <PasswordRules id={rulesId} password={password} />
        <Button type="submit" size="lg" className="w-full" disabled={loading || !email || !password}>
          {loading && <Loader2 aria-hidden className="size-5 animate-spin" />}
          {loading ? t("creating") : t("createAccount")}
        </Button>
      </form>
      <p className="border-t border-border pt-4 text-center text-base font-medium text-muted-foreground">
        {t("haveAccount")}{" "}
        <Link href="/auth/signin" className="font-bold text-primary-readable hover:underline">
          {t("signInLink")}
        </Link>
      </p>
    </AuthShell>
  );
}

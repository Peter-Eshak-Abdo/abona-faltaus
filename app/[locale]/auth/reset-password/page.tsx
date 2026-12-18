// app/[locale]/auth/reset-password/page.tsx
"use client";
export const dynamic = "force-dynamic";

import { SectionSkeleton } from "@/components/loading/PageSkeleton";
import { useRouter } from "@/i18n/navigation";
import { useEffect, useState } from "react";
import AuthShell from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import ActionableErrorCard from "@/components/errors/ActionableErrorCard";
import PasswordField from "@/components/auth/PasswordField";
import PasswordRules from "@/components/auth/PasswordRules";
import { passwordValid } from "@/lib/auth/password-policy";
import { classifyError, type ErrorCode } from "@/lib/errors/error-catalog";
import { supabase } from "@/lib/supabase";
import { Loader2, CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";

export default function ResetPasswordPage() {
  const t = useTranslations("Auth");
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionActive, setSessionActive] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [success, setSuccess] = useState(false);

  const passwordsMatch = password.length > 0 && password === confirmPassword;

  useEffect(() => {
    let mounted = true;

    const checkCurrentAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (mounted) {
          if (session) {
            setSessionActive(true);
          }
          setCheckingSession(false);
        }
      } catch {
        if (mounted) {
          setCheckingSession(false);
        }
      }
    };

    const { data: authListener } = supabase.auth.onAuthStateChange(async (event: string) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
        if (mounted) {
          setSessionActive(true);
          setCheckingSession(false);
        }
      }
    });

    checkCurrentAuth();

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const save = async () => {
    setError(null);

    if (!passwordValid(password)) return setError("auth.weak_password");
    if (!passwordsMatch) return; // said beside the second field

    setLoading(true);

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password: password,
      });

      if (updateError) throw updateError;
      setSuccess(true);
      setTimeout(() => router.push("/auth/profile"), 2500);
    } catch (err) {
      const code = classifyError(err, "auth");
      setError(code === "auth.signin_failed" ? "app.unknown" : code);
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <AuthShell title={t("resetTitle")} backHref="/auth/signin">
        <SectionSkeleton variant="form" count={2} label={t("checkingLink")} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t("resetTitle")} backHref="/auth/signin">
            {success ? (
              <div className="space-y-4 text-center py-4">
                <div className="w-12 h-12 bg-success/10 text-success rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="size-6" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-foreground">{t("passwordChanged")}</h3>
                  <p className="text-xs text-muted-foreground">
                    {t("passwordUpdatedRedirect")}
                  </p>
                </div>
                <Button
                  onClick={() => router.push("/auth/profile")}
                  className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-bold"
                >
                  {t("goToAccount")}
                </Button>
              </div>
            ) : !sessionActive ? (
              <ActionableErrorCard compact code="auth.link_expired" component="auth/reset-password" doing="open reset link" />
            ) : (
              <>
                <p className="text-xs text-muted-foreground text-center leading-relaxed">
                  {t("resetIntro")}
                </p>

                {error && <ActionableErrorCard compact key={error} code={error} onRetry={() => void save()} component="auth/reset-password" doing="change password" />}

                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save();
                  }}
                >
                  <PasswordField label={t("newPassword")} value={password} onChange={setPassword} autoComplete="new-password" describedBy="password-rules" />
                  <PasswordRules id="password-rules" password={password} />
                  <PasswordField label={t("confirmPassword")} value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" />
                  {confirmPassword.length > 0 && !passwordsMatch && <p className="text-sm text-danger">{t("mismatchShort")}</p>}

                  <Button
                    type="submit"
                    className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-bold py-2 h-12 text-sm shadow-sm transition disabled:opacity-50 flex items-center justify-center gap-2"
                    disabled={loading || !passwordValid(password) || !passwordsMatch}
                  >
                    {loading && <Loader2 className="size-4 animate-spin" />}
                    {loading ? t("saving") : t("saveNewPassword")}
                  </Button>
                </form>
              </>
            )}
    </AuthShell>
  );
}

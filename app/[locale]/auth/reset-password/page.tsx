// app/[locale]/auth/reset-password/page.tsx
"use client";
export const dynamic = "force-dynamic";

import { SectionSkeleton } from "@/components/loading/PageSkeleton";
import { Link, useRouter } from "@/i18n/navigation";
import { useEffect, useState } from "react";
import AuthShell from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import { Lock, Eye, EyeOff, Loader2, CheckCircle2, Circle, AlertCircle } from "lucide-react";
import { useTranslations } from "next-intl";

export default function ResetPasswordPage() {
  const t = useTranslations("Auth");
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionActive, setSessionActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Password requirements
  const isMinLength = password.length >= 6;
  const hasLetter = /[a-zA-Z\u0621-\u064A]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const isPasswordValid = isMinLength && hasLetter && hasNumber;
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

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isPasswordValid) {
      setError(t("errors.meetRequirements"));
      return;
    }

    if (password !== confirmPassword) {
      setError(t("errors.mismatch"));
      return;
    }

    setLoading(true);

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password: password,
      });

      if (updateError) {
        console.warn("reset-password: update failed", updateError.status);
        setError(t("errors.updateFailed"));
      } else {
        setSuccess(true);
        setTimeout(() => {
          router.push("/auth/profile");
        }, 2500);
      }
    } catch {
      setError(t("errors.unexpected"));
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
              <div className="space-y-4 text-center py-2">
                <div className="w-12 h-12 bg-primary/10 text-primary-readable rounded-full flex items-center justify-center mx-auto">
                  <AlertCircle className="size-6" />
                </div>
                <div className="space-y-4">
                  <h3 className="text-base font-bold text-foreground">{t("invalidLink")}</h3>
                  <p className="text-xs text-muted-foreground">
                    {t("invalidLinkBody")}
                  </p>
                </div>
                <Link
                  href="/auth/forgot-password"
                  className="w-full block bg-primary hover:bg-primary/90 text-primary-foreground text-center py-8 rounded-xl text-xs font-bold transition"
                >
                  {t("requestNewLink")}
                </Link>
                <Link
                  href="/auth/signin"
                  className="text-xs text-muted-foreground hover:underline block"
                >
                  {t("backToSignInShort")}
                </Link>
              </div>
            ) : (
              <>
                <p className="text-xs text-muted-foreground text-center leading-relaxed">
                  {t("resetIntro")}
                </p>

                {error && (
                  <div className="bg-danger/10 text-danger p-10 rounded-xl text-xs border border-danger/30 flex items-start gap-8">
                    <span className="shrink-0 text-sm">⚠️</span>
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div className="space-y-4">
                    <Label className="text-foreground font-semibold text-xs sm:text-sm">{t("newPassword")}</Label>
                    <div className="relative">
                      <Lock className="absolute start-3 top-1/2 transform -translate-y-1/2 text-muted-foreground size-4" />
                      <Input
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className="ps-10 pl-10 bg-muted text-foreground border-border focus:border-primary focus:ring-ring rounded-xl text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute end-3 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        tabIndex={-1}
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>

                    {/* متطلبات كلمة المرور */}
                    {password.length > 0 && (
                      <div className="bg-muted p-8 rounded-xl border border-border space-y-4 text-xs mt-4">
                        <p className="font-semibold text-muted-foreground text-xs">{t("requirements")}</p>
                        <div className="flex items-center gap-6">
                          {isMinLength ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />
                          ) : (
                            <Circle className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          )}
                          <span className={isMinLength ? "text-success font-medium" : "text-muted-foreground"}>
                            {t("req.min6")}
                          </span>
                        </div>
                        <div className="flex items-center gap-6">
                          {hasLetter ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />
                          ) : (
                            <Circle className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          )}
                          <span className={hasLetter ? "text-success font-medium" : "text-muted-foreground"}>
                            {t("req.letters")}
                          </span>
                        </div>
                        <div className="flex items-center gap-6">
                          {hasNumber ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />
                          ) : (
                            <Circle className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          )}
                          <span className={hasNumber ? "text-success font-medium" : "text-muted-foreground"}>
                            {t("req.numbers")}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <Label className="text-foreground font-semibold text-xs sm:text-sm">{t("confirmPassword")}</Label>
                    <div className="relative">
                      <Lock className="absolute start-3 top-1/2 transform -translate-y-1/2 text-muted-foreground size-4" />
                      <Input
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        className="ps-10 pl-10 bg-muted text-foreground border-border focus:border-primary focus:ring-ring rounded-xl text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute end-3 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        tabIndex={-1}
                      >
                        {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                    {confirmPassword.length > 0 && !passwordsMatch && (
                      <p className="text-xs text-danger">{t("mismatchShort")}</p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-bold py-2 h-12 text-sm shadow-sm transition disabled:opacity-50 flex items-center justify-center gap-2"
                    disabled={loading || !isPasswordValid || !passwordsMatch}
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

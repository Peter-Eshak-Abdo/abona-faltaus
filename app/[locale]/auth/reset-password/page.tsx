// app/[locale]/auth/reset-password/page.tsx
"use client";
export const dynamic = "force-dynamic";

import { Link, useRouter } from "@/i18n/navigation";
import { useEffect, useState } from "react";
import LogoHeader from "@/components/home/LogoHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import { Lock, Eye, EyeOff, Loader2, CheckCircle2, Circle, AlertCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { isRtlLocale } from "@/i18n/routing";

export default function ResetPasswordPage() {
  const t = useTranslations("Auth");
  const router = useRouter();
  const locale = useLocale();
  const isRtl = isRtlLocale(locale);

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
      <div className="min-h-screen text-stone-800 dark:text-zinc-100 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-8 h-8 text-amber-700 animate-spin" />
        <p className="mt-2 text-xs text-stone-500">{t("checkingLink")}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-stone-800 dark:text-zinc-100 flex flex-col items-center" dir={isRtl ? "rtl" : "ltr"}>
      <LogoHeader />
      <div className="w-full max-w-md mx-auto my-1 px-2 mt-4 pt-10">
        <Card className="shadow-lg border-amber-900/10 rounded-2xl overflow-hidden bg-white dark:bg-zinc-900">
          <CardHeader className="border-b border-stone-100 dark:border-zinc-800 pb-2">
            <CardTitle className="text-center text-amber-900 dark:text-amber-500 font-bold text-base">
              {t("resetTitle")}
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-4 p-4">
            {success ? (
              <div className="space-y-4 text-center py-4">
                <div className="w-12 h-12 bg-green-100 dark:bg-green-950/50 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-stone-900 dark:text-zinc-100">{t("passwordChanged")}</h3>
                  <p className="text-xs text-stone-600 dark:text-zinc-400">
                    {t("passwordUpdatedRedirect")}
                  </p>
                </div>
                <Button
                  onClick={() => router.push("/auth/profile")}
                  className="w-full bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-bold"
                >
                  {t("goToAccount")}
                </Button>
              </div>
            ) : !sessionActive ? (
              <div className="space-y-4 text-center py-2">
                <div className="w-12 h-12 bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 rounded-full flex items-center justify-center mx-auto">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div className="space-y-4">
                  <h3 className="text-base font-bold text-stone-900 dark:text-zinc-100">{t("invalidLink")}</h3>
                  <p className="text-xs text-stone-600 dark:text-zinc-400">
                    {t("invalidLinkBody")}
                  </p>
                </div>
                <Link
                  href="/auth/forgot-password"
                  className="w-full block bg-amber-700 hover:bg-amber-800 text-white text-center py-8 rounded-xl text-xs font-bold transition"
                >
                  {t("requestNewLink")}
                </Link>
                <Link
                  href="/auth/signin"
                  className="text-xs text-stone-500 hover:underline block"
                >
                  {t("backToSignInShort")}
                </Link>
              </div>
            ) : (
              <>
                <p className="text-xs text-stone-600 dark:text-zinc-400 text-center leading-relaxed">
                  {t("resetIntro")}
                </p>

                {error && (
                  <div className="bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 p-10 rounded-xl text-xs border border-red-200 dark:border-red-900/50 flex items-start gap-8">
                    <span className="shrink-0 text-sm">⚠️</span>
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div className="space-y-4">
                    <Label className="text-stone-700 dark:text-zinc-300 font-semibold text-xs sm:text-sm">{t("newPassword")}</Label>
                    <div className="relative">
                      <Lock className="absolute right-3 top-1/2 transform -translate-y-1/2 text-stone-400 w-4 h-4" />
                      <Input
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className="ps-10 pl-10 bg-stone-50 dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 border-stone-200 dark:border-zinc-700 focus:border-amber-700 focus:ring-amber-700 rounded-xl text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute left-3 top-1/2 transform -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                        tabIndex={-1}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* متطلبات كلمة المرور */}
                    {password.length > 0 && (
                      <div className="bg-stone-50 dark:bg-zinc-800/60 p-8 rounded-xl border border-stone-200/60 dark:border-zinc-700/60 space-y-4 text-xs mt-4">
                        <p className="font-semibold text-stone-600 dark:text-zinc-400 text-[11px]">{t("requirements")}</p>
                        <div className="flex items-center gap-6">
                          {isMinLength ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0" />
                          ) : (
                            <Circle className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          )}
                          <span className={isMinLength ? "text-green-700 dark:text-green-400 font-medium" : "text-stone-500 dark:text-zinc-400"}>
                            {t("req.min6")}
                          </span>
                        </div>
                        <div className="flex items-center gap-6">
                          {hasLetter ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0" />
                          ) : (
                            <Circle className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          )}
                          <span className={hasLetter ? "text-green-700 dark:text-green-400 font-medium" : "text-stone-500 dark:text-zinc-400"}>
                            {t("req.letters")}
                          </span>
                        </div>
                        <div className="flex items-center gap-6">
                          {hasNumber ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0" />
                          ) : (
                            <Circle className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          )}
                          <span className={hasNumber ? "text-green-700 dark:text-green-400 font-medium" : "text-stone-500 dark:text-zinc-400"}>
                            {t("req.numbers")}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <Label className="text-stone-700 dark:text-zinc-300 font-semibold text-xs sm:text-sm">{t("confirmPassword")}</Label>
                    <div className="relative">
                      <Lock className="absolute right-3 top-1/2 transform -translate-y-1/2 text-stone-400 w-4 h-4" />
                      <Input
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        className="ps-10 pl-10 bg-stone-50 dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 border-stone-200 dark:border-zinc-700 focus:border-amber-700 focus:ring-amber-700 rounded-xl text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute left-3 top-1/2 transform -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                        tabIndex={-1}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {confirmPassword.length > 0 && !passwordsMatch && (
                      <p className="text-[11px] text-red-500">{t("mismatchShort")}</p>
                    )}
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-amber-700 hover:bg-amber-800 text-white rounded-xl font-bold py-2 h-12 text-sm shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
                    disabled={loading || !isPasswordValid || !passwordsMatch}
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    {loading ? t("saving") : t("saveNewPassword")}
                  </Button>
                </form>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// app/auth/signin/page.tsx
"use client";
import { normalizeEmail } from "@/lib/normalize-input";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import LogoHeader from "@/components/home/LogoHeader";
import { Link, useRouter } from "@/i18n/navigation";
import BackButton from "@/components/navigation/BackButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import { Mail, Lock, Eye, EyeOff, Loader2 } from "lucide-react";
import { authCooldownSeconds, clearAuthFailures, cooldownMessage, isAuthRateLimitError, recordAuthFailure } from "@/lib/auth-throttle";

export default function SignInPage() {
  const t = useTranslations("Auth");
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange(async (event: string, session) => {
      if (event === "SIGNED_IN" && session) {
        router.push("/auth/profile");
      }
    });
    return () => authListener.subscription.unsubscribe();
  }, [router]);

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const wait = authCooldownSeconds("login");
    if (wait > 0) {
      setError(cooldownMessage(wait));
      return;
    }
    setLoading(true);
    setError("");

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: normalizeEmail(email),
        password,
      });

      if (error) {
        const locked = recordAuthFailure("login");
        const msg = error.message.toLowerCase();
        if (isAuthRateLimitError(error) || locked > 0) {
          setError(cooldownMessage(Math.max(locked, isAuthRateLimitError(error) ? 60 : 0)));
        } else if (msg.includes("invalid login credentials")) {
          setError(t("errors.invalidCredentials"));
        } else if (msg.includes("email not confirmed")) {
          setError(t("errors.confirmEmailFirst"));
        } else {
          setError(t("errors.signInFailed"));
        }
        setLoading(false);
      } else {
        clearAuthFailures("login");
        router.replace("/auth/profile");
      }
    } catch {
      setError(t("errors.unexpected"));
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    try {
      await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/api/callback`,
          queryParams: { access_type: 'offline', prompt: 'consent' },
          skipBrowserRedirect: false,
        }
      });
    } catch {
      setError(t("errors.google"));
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen text-stone-800 flex flex-col items-center">
      <LogoHeader />
      <div className="w-full max-w-md mx-auto my-1 px-2 mt-4 pt-20">
        <Card className="shadow-xl border-amber-900/10 rounded-2xl overflow-hidden bg-white dark:bg-zinc-900">
          <CardHeader className="border-b border-stone-100 dark:border-zinc-800 pb-2">
            <CardTitle className="text-center flex flex-row text-amber-900 dark:text-amber-500 font-bold text-lg">
              <div className="flex flex-row justify-between w-full items-center">
                <BackButton />
                <p className="flex-1 text-center font-bold">{t("signInTitle")}</p>
                <div className="w-32" />
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-2">
            {error && (
              <div className="bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 p-2 rounded-xl text-xs sm:text-sm border border-red-200 dark:border-red-900/50 flex items-start gap-1">
                <span className="shrink-0 text-base">⚠️</span>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleEmailSignIn} className="space-y-2">
              <div className="space-y-1">
                <Label className="text-stone-700 dark:text-zinc-300 font-semibold text-xs sm:text-sm">{t("email")}</Label>
                <div className="relative">
                  <Mail className="absolute right-2 top-1/2 transform -translate-y-1/2 text-stone-400 w-8 h-8" />
                  <Input
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="ps-12 bg-stone-50 dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 border-stone-200 dark:border-zinc-700 focus:border-amber-700 focus:ring-amber-700 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-stone-700 dark:text-zinc-300 font-semibold text-xs sm:text-sm">{t("password")}</Label>
                  <Link
                    href="/auth/forgot-password"
                    className="text-xs text-amber-700 dark:text-amber-500 hover:underline font-semibold"
                  >
                    {t("forgotLink")}
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="absolute right-2 top-1/2 transform -translate-y-1/2 text-stone-400 w-8 h-8" />
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="ps-12 pl-4 bg-stone-50 dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 border-stone-200 dark:border-zinc-700 focus:border-amber-700 focus:ring-amber-700 rounded-xl text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute left-4 top-1/2 transform -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                    aria-label={showPassword ? t("hidePassword") : t("showPassword")}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff className="w-8 h-8" /> : <Eye className="w-8 h-8" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                className="w-full bg-amber-700 hover:bg-amber-800 text-white rounded-xl font-bold py-1 h-12 text-lg shadow-md transition disabled:opacity-50 flex items-center justify-center gap-1"
                disabled={loading}
              >
                {loading && <Loader2 className="w-16 h-16 animate-spin" />}
                {loading ? t("signingIn") : t("signInButton")}
              </Button>
            </form>

            <div className="relative my-1">
              <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-stone-200 dark:border-zinc-800"></span></div>
              <div className="relative flex justify-center text-xs"><span className="px-1 bg-white dark:bg-zinc-900 text-stone-500 dark:text-stone-300 font-medium">{t("or")}</span></div>
            </div>

            <Button
              variant="outline"
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading}
              className="w-full border-stone-200 dark:border-zinc-700 text-stone-700 dark:text-zinc-200 hover:bg-stone-50 dark:hover:bg-zinc-800 rounded-xl flex gap-1 items-center justify-center h-12 text-sm font-semibold transition"
            >
              {googleLoading ? (
                <Loader2 className="w-12 h-12 animate-spin" />
              ) : (
                <svg className="w-12 h-12" viewBox="0 -2 28 28">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
              )}
              <span>{t("continueGoogle")}</span>
            </Button>

            <p className="text-center text-lg sm:text-lg text-stone-600 dark:text-zinc-400 font-medium pt-4 border-t border-stone-100 dark:border-zinc-800">
              {t("noAccount")}{" "}
              <Link href="/auth/signup" className="text-amber-700 shadow-xl dark:text-amber-500 hover:underline font-bold">
                {t("createAccountLink")}
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

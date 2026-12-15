// app/auth/signup/page.tsx
"use client";
import { toast } from "sonner";
import { normalizeEmail } from "@/lib/normalize-input";
import { useTranslations } from "next-intl";
export const dynamic = 'force-dynamic';
import { useEffect, useState } from "react";
import LogoHeader from "@/components/home/LogoHeader";
import { Link, useRouter } from "@/i18n/navigation";
import BackButton from "@/components/navigation/BackButton";
import { supabase } from "@/lib/supabase";
import { User, Mail, Lock, CheckCircle2, Circle, Eye, EyeOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/error-message";
import { authCooldownSeconds, cooldownMessage, recordAuthFailure } from "@/lib/auth-throttle";

export default function SignUpPage() {
  const t = useTranslations("Auth");
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // قواعد التحقق من كلمة المرور
  const isMinLength = password.length >= 6;
  const hasLetter = /[a-zA-Z\u0621-\u064A]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const isPasswordValid = isMinLength && hasLetter && hasNumber;

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange(async (event: string, session) => {
      if (event === "SIGNED_IN" && session) {
        router.push("/auth/profile");
      }
    });
    return () => authListener.subscription.unsubscribe();
  }, [router]);

  const translateError = (errMessage: string): string => {
    const msg = errMessage.toLowerCase();
    if (msg.includes("password should be at least")) {
      return t("errors.min6");
    }
    if (msg.includes("user already registered") || msg.includes("already registered")) {
      return t("errors.alreadyRegistered");
    }
    if (msg.includes("invalid email") || msg.includes("email address is invalid")) {
      return t("errors.badEmailFormat");
    }
    if (msg.includes("signup rate limit")) {
      return t("errors.tooMany");
    }
    // Unknown provider errors are not shown verbatim (English, technical, sometimes internal).
    return t("errors.signUpFailed");
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!isMinLength) {
      setError(t("errors.tooShort"));
      return;
    }
    if (!hasLetter) {
      setError(t("errors.needLetters"));
      return;
    }
    if (!hasNumber) {
      setError(t("errors.needNumbers"));
      return;
    }

    const wait = authCooldownSeconds("signup");
    if (wait > 0) {
      setError(cooldownMessage(wait));
      return;
    }
    setLoading(true);

    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: normalizeEmail(email),
        password,
        options: { data: { full_name: name.trim() } },
      });

      if (signUpError) throw signUpError;
      if (data.user) {
        if (data.session === null) {
          toast.success(t("accountCreated"), { duration: 10_000 });
        }
      }
    } catch (err) {
      const locked = recordAuthFailure("signup");
      setError(locked ? cooldownMessage(locked) : translateError(errorMessage(err)));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen text-stone-800 flex flex-col items-center">
      <LogoHeader />
      <div className="w-full max-w-md mx-auto my-2 px-2 mt-4 pt-20">
        <Card className="shadow-xl border-amber-900/10 rounded-2xl overflow-hidden bg-white dark:bg-zinc-900">
          <CardHeader className="border-b border-stone-100 dark:border-zinc-800 pb-2">
            <CardTitle className="text-center text-amber-900 flex-row dark:text-amber-500 font-bold text-lg">
              <div className="flex flex-row justify-between w-full items-center">
                <BackButton />
                <p className="flex-1 text-center font-bold">{t("signUpTitle")}</p>
                <div className="w-32" />
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-2">
            {error && (
              <div className="bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 p-4 rounded-xl text-xs sm:text-sm border border-red-200 dark:border-red-900/50 flex items-start gap-1">
                <span className="shrink-0 text-base">⚠️</span>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSignUp} className="space-y-2">
              <div className="space-y-2">
                <Label className="text-stone-700 dark:text-zinc-300 font-semibold text-xs sm:text-sm">{t("name")}</Label>
                <div className="relative">
                  <User className="absolute right-2 top-1/2 transform -translate-y-1/2 text-stone-400 w-8 h-8" />
                  <Input
                    type="text"
                    placeholder={t("namePlaceholder")}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="ps-12 bg-stone-50 dark:bg-zinc-800 text-stone-900 dark:text-zinc-100 border-stone-200 dark:border-zinc-700 focus:border-amber-700 focus:ring-amber-700 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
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
                <Label className="text-stone-700 dark:text-zinc-300 font-semibold text-xs sm:text-sm">{t("password")}</Label>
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
                    aria-label={showPassword ? t("hidePassword") : t("showPassword")}
                    aria-pressed={showPassword}
                    className="absolute left-2 top-1/2 transform -translate-y-1/2 text-stone-500 hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-200"
                  >
                    {showPassword ? <EyeOff className="w-8 h-8" /> : <Eye className="w-8 h-8" />}
                  </button>
                </div>

                {/* مؤشرات شروط كلمة المرور */}
                {password.length > 0 && (
                  <div className="bg-stone-50 dark:bg-zinc-800/60 p-2 rounded-xl border border-stone-200/60 dark:border-zinc-700/60 space-y-2 text-xs mt-2">
                    <p className="font-semibold text-stone-600 dark:text-zinc-400 mb-2">{t("requirements")}</p>
                    <div className="flex items-center gap-2">
                      {isMinLength ? (
                        <CheckCircle2 className="w-6 h-6 text-green-600 shrink-0" />
                      ) : (
                        <Circle className="w-6 h-6 text-stone-400 shrink-0" />
                      )}
                      <span className={isMinLength ? "text-green-700 dark:text-green-400 font-medium" : "text-stone-500 dark:text-zinc-400"}>
                        {t("req.min6")}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {hasLetter ? (
                        <CheckCircle2 className="w-6 h-6 text-green-600 shrink-0" />
                      ) : (
                        <Circle className="w-6 h-6 text-stone-400 shrink-0" />
                      )}
                      <span className={hasLetter ? "text-green-700 dark:text-green-400 font-medium" : "text-stone-500 dark:text-zinc-400"}>
                        {t("req.letters")}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {hasNumber ? (
                        <CheckCircle2 className="w-6 h-6 text-green-600 shrink-0" />
                      ) : (
                        <Circle className="w-6 h-6 text-stone-400 shrink-0" />
                      )}
                      <span className={hasNumber ? "text-green-700 dark:text-green-400 font-medium" : "text-stone-500 dark:text-zinc-400"}>
                        {t("req.numbers")}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <Button
                type="submit"
                disabled={loading || (password.length > 0 && !isPasswordValid)}
                className="w-full bg-amber-700 hover:bg-amber-800 text-white rounded-xl font-bold py-2 h-8 text-xl shadow-md transition disabled:opacity-50"
              >
                {loading ? t("creating") : t("createAccount")}
              </Button>
            </form>

            <p className="text-center text-lg sm:text-lg text-stone-600 dark:text-zinc-400 font-medium pt-4 border-t border-stone-100 dark:border-zinc-800">
              {t("haveAccount")}{" "}
              <Link href="/auth/signin" className="text-amber-700 dark:text-amber-500 hover:underline font-bold">
                {t("signInLink")}
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

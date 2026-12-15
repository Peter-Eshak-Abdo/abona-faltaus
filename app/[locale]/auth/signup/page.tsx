// app/auth/signup/page.tsx
"use client";
import { toast } from "sonner";
import { normalizeEmail } from "@/lib/normalize-input";
import { useTranslations } from "next-intl";
export const dynamic = 'force-dynamic';
import { useEffect, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { supabase } from "@/lib/supabase";
import { User, Mail, Lock, CheckCircle2, Circle, Eye, EyeOff } from "lucide-react";
import AuthShell from "@/components/auth/AuthShell";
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
    <AuthShell title={t("signUpTitle")}>
            {error && (
              <div className="bg-danger/10 text-danger p-4 rounded-xl text-xs sm:text-sm border border-danger/30 flex items-start gap-1">
                <span className="shrink-0 text-base">⚠️</span>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSignUp} className="space-y-2">
              <div className="space-y-2">
                <Label className="text-foreground font-semibold text-xs sm:text-sm">{t("name")}</Label>
                <div className="relative">
                  <User className="absolute start-2 top-1/2 transform -translate-y-1/2 text-muted-foreground size-5" />
                  <Input
                    type="text"
                    placeholder={t("namePlaceholder")}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="ps-12 bg-muted text-foreground border-border focus:border-primary focus:ring-ring rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-foreground font-semibold text-xs sm:text-sm">{t("email")}</Label>
                <div className="relative">
                  <Mail className="absolute start-2 top-1/2 transform -translate-y-1/2 text-muted-foreground size-5" />
                  <Input
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="ps-12 bg-muted text-foreground border-border focus:border-primary focus:ring-ring rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-foreground font-semibold text-xs sm:text-sm">{t("password")}</Label>
                <div className="relative">
                  <Lock className="absolute start-2 top-1/2 transform -translate-y-1/2 text-muted-foreground size-5" />
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="ps-12 pe-12 bg-muted text-foreground border-border focus:border-primary focus:ring-ring rounded-xl text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? t("hidePassword") : t("showPassword")}
                    aria-pressed={showPassword}
                    className="absolute end-2 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                  </button>
                </div>

                {/* مؤشرات شروط كلمة المرور */}
                {password.length > 0 && (
                  <div className="bg-muted p-2 rounded-xl border border-border space-y-2 text-xs mt-2">
                    <p className="font-semibold text-muted-foreground mb-2">{t("requirements")}</p>
                    <div className="flex items-center gap-2">
                      {isMinLength ? (
                        <CheckCircle2 className="size-6 text-success shrink-0" />
                      ) : (
                        <Circle className="size-6 text-muted-foreground shrink-0" />
                      )}
                      <span className={isMinLength ? "text-success font-medium" : "text-muted-foreground"}>
                        {t("req.min6")}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {hasLetter ? (
                        <CheckCircle2 className="size-6 text-success shrink-0" />
                      ) : (
                        <Circle className="size-6 text-muted-foreground shrink-0" />
                      )}
                      <span className={hasLetter ? "text-success font-medium" : "text-muted-foreground"}>
                        {t("req.letters")}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {hasNumber ? (
                        <CheckCircle2 className="size-6 text-success shrink-0" />
                      ) : (
                        <Circle className="size-6 text-muted-foreground shrink-0" />
                      )}
                      <span className={hasNumber ? "text-success font-medium" : "text-muted-foreground"}>
                        {t("req.numbers")}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <Button
                type="submit"
                disabled={loading || (password.length > 0 && !isPasswordValid)}
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-bold py-2 h-8 text-xl shadow-sm transition disabled:opacity-50"
              >
                {loading ? t("creating") : t("createAccount")}
              </Button>
            </form>

            <p className="text-center text-base text-muted-foreground font-medium pt-4 border-t border-border">
              {t("haveAccount")}{" "}
              <Link href="/auth/signin" className="text-primary-readable hover:underline font-bold">
                {t("signInLink")}
              </Link>
            </p>
    </AuthShell>
  );
}

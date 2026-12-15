// app/[locale]/auth/forgot-password/page.tsx
"use client";
export const dynamic = "force-dynamic";

import { normalizeEmail } from "@/lib/normalize-input";
import { Link } from "@/i18n/navigation";
import { useState } from "react";
import AuthShell from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import { Mail, Loader2, CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { authCooldownSeconds, cooldownMessage, recordAuthFailure } from "@/lib/auth-throttle";

export default function ForgotPasswordPage() {
  const t = useTranslations("Auth");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalizeEmail(email)) return;
    const wait = authCooldownSeconds("reset");
    if (wait > 0) {
      setError(cooldownMessage(wait));
      return;
    }

    setLoading(true);
    setError(null);
    // Every send counts (success or not): reset e-mails are a classic spam vector.
    recordAuthFailure("reset");

    try {
      const redirectUrl = `${window.location.origin}/auth/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email), {
        redirectTo: redirectUrl,
      });

      if (resetError) {
        const msg = resetError.message.toLowerCase();
        if (msg.includes("rate limit") || msg.includes("too many requests")) {
          setError(t("errors.tooManyWait"));
        } else if (msg.includes("invalid email")) {
          setError(t("errors.badEmailFormat"));
        } else {
          setError(t("errors.resetLinkFailed"));
        }
      } else {
        setSent(true);
      }
    } catch {
      setError(t("errors.unexpected"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title={t("forgotTitle")} backHref="/auth/signin">
            {sent ? (
              <div className="space-y-4 text-center py-4">
                <div className="w-12 h-12 bg-success/10 text-success rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="size-6" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-foreground">{t("linkSent")}</h3>
                  <p className="text-xs text-muted-foreground">
                    {t("sentTo")} <span className="font-semibold text-primary-readable">{email}</span>. {t("sentFollow")}
                  </p>
                </div>
                <div className="pt-2 flex flex-col gap-2">
                  <Button
                    variant="outline"
                    onClick={() => { setSent(false); }}
                    className="w-full text-xs font-semibold rounded-xl"
                  >
                    {t("resendOther")}
                  </Button>
                  <Link
                    href="/auth/signin"
                    className="text-xs text-primary-readable hover:underline font-bold inline-flex items-center justify-center gap-4"
                  >
                    {t("backToSignIn")}
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <p className="text-xs text-muted-foreground text-center leading-relaxed">
                  {t("forgotIntro")}
                </p>

                {error && (
                  <div className="bg-danger/10 text-danger p-10 rounded-xl text-xs border border-danger/30 flex items-start gap-8">
                    <span className="shrink-0 text-sm">⚠️</span>
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-4">
                    <Label className="text-foreground font-semibold text-xs sm:text-sm">{t("email")}</Label>
                    <div className="relative">
                      <Mail className="absolute start-3 top-1/2 transform -translate-y-1/2 text-muted-foreground size-4" />
                      <Input
                        type="email"
                        placeholder="name@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        className="ps-10 bg-muted text-foreground border-border focus:border-primary focus:ring-ring rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-bold py-2 h-12 text-sm shadow-sm transition disabled:opacity-50 flex items-center justify-center gap-2"
                    disabled={loading || !normalizeEmail(email)}
                  >
                    {loading && <Loader2 className="size-4 animate-spin" />}
                    {loading ? t("sendingLink") : t("sendResetLink")}
                  </Button>
                </form>

                <div className="pt-8 text-center border-t border-border">
                  <Link
                    href="/auth/signin"
                    className="text-xs text-primary-readable hover:underline font-bold inline-flex items-center gap-4"
                  >
                    <span>{t("rememberedSignIn")}</span>
                  </Link>
                </div>
              </>
            )}
    </AuthShell>
  );
}

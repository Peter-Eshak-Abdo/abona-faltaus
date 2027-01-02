"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { LogIn, UserPlus } from "lucide-react";
import { SurfaceCard } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/** What an account is good for here, and the way to it and back. */
export default function SignInCard({ next, children }: { next: string; children: ReactNode }) {
  const t = useTranslations("Shell");
  return (
    <SurfaceCard className="grid gap-3 print:hidden" data-testid="sign-in-card">
      <div className="leading-relaxed">{children}</div>
      <div className="flex flex-wrap gap-2">
        <Button asChild className="min-h-11">
          <Link href={`/auth/signin?next=${encodeURIComponent(next)}`}><LogIn aria-hidden /> {t("signIn")}</Link>
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/auth/signup"><UserPlus aria-hidden /> {t("signUp")}</Link>
        </Button>
      </div>
    </SurfaceCard>
  );
}

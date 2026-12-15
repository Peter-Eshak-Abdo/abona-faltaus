"use client";

import { CalendarX2, CloudOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

/**
 * Full-page answer for a shared link that does not open: `missing` (ended, deleted or mistyped) points to what
 * the visitor can do next; `offline` (the request failed) offers to try again.
 */
export default function UnavailableCard({ reason, what, onRetry }: { reason: "missing" | "offline"; what: "quiz" | "question" | "form"; onRetry: () => void }) {
  const t = useTranslations("Resilience");
  const missing = reason === "missing";
  const Icon = missing ? CalendarX2 : CloudOff;
  return (
    <div data-page-main className="flex min-h-[70vh] items-center justify-center p-4">
      <div role="alert" data-testid="unavailable-card" className="w-full max-w-md space-y-3 rounded-2xl border border-border bg-card p-6 text-center text-card-foreground shadow-lg">
        <Icon aria-hidden className="mx-auto size-12 text-muted-foreground" />
        <h1 className="text-xl font-bold">{missing ? t(`missing.${what}`) : t("offlineTitle")}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{missing ? t("missingBody") : t("offlineBody")}</p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <button type="button" onClick={onRetry} className="min-h-11 rounded-lg bg-primary px-5 font-bold text-primary-foreground">
            {t("retry")}
          </button>
          <Link href={what === "quiz" ? "/exam" : "/"} className="inline-flex min-h-11 items-center rounded-lg border border-border px-5 font-bold">
            {what === "quiz" ? t("otherQuizzes") : t("home")}
          </Link>
        </div>
      </div>
    </div>
  );
}

"use client";

import { CloudOff } from "lucide-react";
import { useTranslations } from "next-intl";

/** Inside a page, where the content would be: the request failed (which is not the same as "nothing found"). */
export default function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("Resilience");
  return (
    <div role="alert" className="space-y-3 rounded-3xl border border-border bg-card px-4 py-8 text-center text-card-foreground">
      <CloudOff aria-hidden className="mx-auto size-12 text-muted-foreground" />
      <p className="mx-auto max-w-md text-sm leading-relaxed">{t("offlineBody")}</p>
      <button type="button" onClick={onRetry} className="min-h-11 rounded-lg bg-primary px-5 font-bold text-primary-foreground">
        {t("retry")}
      </button>
    </div>
  );
}

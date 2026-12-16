"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { dateLocale } from "@/lib/date-locale";
import { fetchWithTimeout } from "@/lib/fetch-timeout";

/** When the site last changed (through our own cached route, never GitHub directly). Says nothing when unknown. */
export default function LastUpdate() {
  const t = useTranslations("Info");
  const locale = useLocale();
  const [date, setDate] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!navigator.onLine) return;
    fetchWithTimeout("/api/github/latest-commit")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { available?: boolean; date?: string } | null) => !cancelled && d?.available && d.date && setDate(d.date))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <p className="min-h-7 text-sm text-muted-foreground">
      {date && (
        <>
          {t("siteUpdated")} <time dateTime={date}>{new Date(date).toLocaleDateString(dateLocale(locale), { dateStyle: "long" })}</time>
        </>
      )}
    </p>
  );
}

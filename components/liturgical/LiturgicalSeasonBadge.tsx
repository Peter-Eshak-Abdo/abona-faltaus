"use client";

import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { labelFor } from "@/lib/labels";
import { useLiturgicalTheme } from "./LiturgicalThemeProvider";

/** Today's occasion + tune, in the theme's own colours (AA-checked tokens). Links to the calendar. */
export default function LiturgicalSeasonBadge({ className = "" }: { className?: string }) {
  const { today, todayName, todayNameEn, active } = useLiturgicalTheme();
  const locale = useLocale();
  const ar = locale === "ar";
  if (!today) return null; // server render / hydration: decided on the client only
  const shown = active ?? today;
  return (
    <Link
      href="/calendar"
      data-testid="liturgical-badge"
      className={`inline-flex min-h-8 max-w-full items-center gap-2 rounded-full bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-sm ring-1 ring-ring/40 transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 ${className}`}
      title={ar ? shown.motifAr : undefined}
    >
      <span className="truncate">{ar ? todayName || shown.nameAr : todayNameEn || shown.nameEn}</span>
      <span aria-hidden className="opacity-60">•</span>
      <span className="shrink-0">{labelFor(shown.tuneAr, locale)}</span>
    </Link>
  );
}

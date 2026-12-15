"use client";

import { BookOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import ArLabel from "@/components/ArLabel";
import { Link } from "@/i18n/navigation";
import { LAST_READING_KEY, parseLastReading, type LastReading } from "@/lib/last-reading";
import { useStoredState } from "@/lib/use-stored-state";

/** One tap back to the last Bible chapter or prayer. Renders nothing on a first visit. */
export default function ContinueReading() {
  const t = useTranslations("Resilience");
  const [last] = useStoredState<LastReading | null>(LAST_READING_KEY, null, { parse: parseLastReading });
  if (!last) return null;
  return (
    <Link
      href={last.href}
      data-testid="continue-reading"
      className="flex min-h-11 max-w-full items-center gap-2 rounded-2xl border border-primary/30 bg-card px-3 py-2 text-sm font-bold text-foreground shadow-sm"
    >
      <BookOpen aria-hidden className="size-4 shrink-0 text-primary-readable" />
      <span className="truncate">
        {t("continueReading")}: <ArLabel>{last.title}</ArLabel> {last.detail}
      </span>
    </Link>
  );
}

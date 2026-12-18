"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MessageSquareHeart, PenLine } from "lucide-react";
import ReviewCard from "@/components/reviews/ReviewCard";
import { Stars } from "@/components/reviews/Stars";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { EMPTY_SUMMARY, type ReviewSummary } from "@/lib/reviews";

/** Home page: what the community says, and the way to add one's own voice. Without a connection only the invitation. */
export default function ReviewsShowcase() {
  const t = useTranslations("Reviews");
  const locale = useLocale();
  const [summary, setSummary] = useState<ReviewSummary | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    fetch("/api/reviews/summary", { signal: stop.signal })
      .then((res) => (res.ok ? (res.json() as Promise<ReviewSummary>) : EMPTY_SUMMARY))
      .then(setSummary)
      .catch(() => !stop.signal.aborted && setSummary(EMPTY_SUMMARY));
    return () => stop.abort();
  }, []);

  return (
    <section aria-labelledby="reviews-title" data-testid="reviews-showcase">
      <SurfaceCard>
        <SectionHeading id="reviews-title" icon={<MessageSquareHeart />} hint={t("homeHint")}>
          {t("homeTitle")}
        </SectionHeading>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {summary === null ? (
            <Skeleton className="h-12 w-48" />
          ) : (
            summary.total > 0 && (
              <p className="flex items-center gap-3">
                <span className="font-heading text-4xl font-bold">{summary.average.toLocaleString(locale, { minimumFractionDigits: 1 })}</span>
                <span className="grid gap-1">
                  <Stars value={summary.average} className="text-xl" />
                  <span className="text-sm text-muted-foreground">{summary.total ? t("count", { count: summary.total.toLocaleString(locale) }) : t("none")}</span>
                </span>
              </p>
            )
          )}
          <span className="flex flex-wrap gap-2">
            <Button asChild className="min-h-11">
              <Link href="/review">
                <PenLine aria-hidden /> {t("rateTheSite")}
              </Link>
            </Button>
            {!!summary?.total && (
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/review#all">{t("seeAll")}</Link>
              </Button>
            )}
          </span>
        </div>
        {!!summary?.recent.length && (
          <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {summary.recent.map((r) => (
              <li key={r.id} className="min-w-0">
                <ReviewCard review={r} clamp className="h-full shadow-none" />
              </li>
            ))}
          </ul>
        )}
      </SurfaceCard>
    </section>
  );
}

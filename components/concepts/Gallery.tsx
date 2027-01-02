"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { MessageSquarePlus } from "lucide-react";
import { openFeedback } from "@/components/feedback/FeedbackButton";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { CONCEPTS, type Two } from "@/lib/design-concepts";

/** The three ideas side by side. The home page of the site stays as it is. */
export default function Gallery() {
  const t = useTranslations("Concepts");
  const locale = useLocale();
  const say = (x: Two) => (locale === "ar" ? x.ar : x.en);
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("intro")} width="xl" />
      <PageShell width="xl" className="grid grid-cols-[minmax(0,1fr)] gap-5">
        {CONCEPTS.map((c, i) => (
          <SurfaceCard key={c.id} data-testid="concept" className="grid grid-cols-[minmax(0,1fr)] items-center gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Link href={`/design-concepts/${c.id}`} tabIndex={-1} aria-hidden className="relative block pb-8 pe-10 sm:pe-16">
              <Image src={`/images/concepts/${c.id}-desktop.webp`} alt="" width={1440} height={900} sizes="(min-width: 64rem) 45rem, 92vw" priority={i === 0} className="h-auto w-full rounded-lg border border-border" />
              <Image src={`/images/concepts/${c.id}-mobile.webp`} alt="" width={390} height={844} sizes="9rem" className="absolute bottom-0 end-0 h-auto w-1/5 rounded-lg border-2 border-card shadow-lg" />
            </Link>
            <div className="grid content-start gap-3">
              <h2 className="font-heading text-2xl font-bold leading-snug">{say(c.name)}</h2>
              <p className="leading-relaxed">{say(c.idea)}</p>
              <ul aria-hidden className="flex h-8 overflow-hidden rounded-lg border border-border">{c.colours.map((x) => <li key={x} className="flex-1" style={{ background: x }} />)}</ul>
              <dl className="grid gap-2 text-sm leading-relaxed">
                <div><dt className="font-bold">{t("fits")}</dt><dd className="text-muted-foreground">{say(c.fits)}</dd></div>
                <div><dt className="font-bold">{t("care")}</dt><dd className="text-muted-foreground">{say(c.care)}</dd></div>
              </dl>
              <Button asChild className="min-h-12 justify-self-start px-6"><Link href={`/design-concepts/${c.id}`}>{t("open")}<span className="sr-only"> {say(c.name)}</span></Link></Button>
            </div>
          </SurfaceCard>
        ))}
        <SurfaceCard className="flex flex-wrap items-center justify-between gap-3">
          <p className="leading-relaxed">{t("ask")}</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={openFeedback}><MessageSquarePlus aria-hidden /> {t("tell")}</Button>
        </SurfaceCard>
      </PageShell>
    </>
  );
}

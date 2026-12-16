import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import DailyVerseCard from "@/components/daily-verse/DailyVerseCard";
import DailyVersePageClient from "./DailyVersePageClient";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import poolMeta from "@/public/data/daily-verses.json";

export default async function DailyVersePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "DailyVerse" });
  return (
    <>
      <PageHeader title={t("title")} width="md" />
      <PageShell width="md" className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("poolInfo", { count: poolMeta.count })}</p>
      <Suspense fallback={<DailyVerseCard />}>
        <DailyVersePageClient />
      </Suspense>
      </PageShell>
    </>
  );
}

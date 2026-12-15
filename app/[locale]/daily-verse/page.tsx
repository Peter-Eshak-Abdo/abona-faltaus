import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { naskh } from "@/components/liturgy-reader/fonts";
import DailyVerseCard from "@/components/daily-verse/DailyVerseCard";
import DailyVersePageClient from "./DailyVersePageClient";
import BackButton from "@/components/navigation/BackButton";
import poolMeta from "@/public/data/daily-verses.json";

export default async function DailyVersePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "DailyVerse" });
  return (
    <div data-page-main className={`${naskh.variable} mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6`}>
      <div className="flex items-center gap-2">
        <BackButton />
        <h1 className="text-2xl font-black">{t("title")}</h1>
      </div>
      <p className="text-sm text-muted-foreground">{t("poolInfo", { count: poolMeta.count })}</p>
      <Suspense fallback={<DailyVerseCard />}>
        <DailyVersePageClient />
      </Suspense>
    </div>
  );
}

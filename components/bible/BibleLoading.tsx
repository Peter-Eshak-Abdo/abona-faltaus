"use client";
import { useTranslations } from "next-intl";
import EagleLoader from "@/components/EagleLoader";

interface BibleLoadingProps {
  loadingStatus: string;
  loadProgress: number;
  tipIndex?: number;
  tips?: string[];
}

export default function BibleLoading({
  loadingStatus,
  loadProgress,
  tips,
}: BibleLoadingProps) {
  const t = useTranslations("Chrome");
  return (
    <EagleLoader
      statusText={loadingStatus || t("loadingBible")}
      progress={loadProgress}
      tips={tips}
      fullScreen={true}
    />
  );
}


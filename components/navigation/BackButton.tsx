"use client";

import React from "react";
import { useRouter } from "@/i18n/navigation";
import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

interface BackButtonProps {
  className?: string;
  iconSize?: number;
  title?: string;
  fallbackUrl?: string;
  /** Always go to `fallbackUrl` instead of the previous page (pages whose previous page would send you back here). */
  toParent?: boolean;
  children?: React.ReactNode;
}

export default function BackButton({
  className = "grid size-11 shrink-0 place-items-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  iconSize = 20,
  title: titleProp,
  fallbackUrl = "/",
  toParent = false,
  children,
}: BackButtonProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Navigation");
  const title = titleProp ?? t("back");
  const isRtl = locale === "ar";

  const handleBack = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!toParent && typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(fallbackUrl);
    }
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      className={className}
      title={title}
      aria-label={title}
    >
      {children ? (
        children
      ) : (
        <ArrowRight aria-hidden size={iconSize} className={isRtl ? "" : "rotate-180"} />
      )}
    </button>
  );
}

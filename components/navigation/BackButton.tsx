"use client";

import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { goingBack } from "@/lib/navigation/back-transition";
import { siteHistory, stepsBack } from "@/lib/navigation/history";
import { cn } from "@/lib/utils";

interface BackButtonProps {
  className?: string;
  iconSize?: number;
  title?: string;
  fallbackUrl?: string;
  /** Always go to `fallbackUrl` instead of the previous page (pages whose previous page would send you back here). */
  toParent?: boolean;
  children?: ReactNode;
}

/**
 * Back. The arrow points to where the earlier page comes from: right in Arabic, left in English and Coptic; it leans
 * that way under the pointer and the button gives way under the finger.
 */
export default function BackButton({ className, iconSize = 20, title: titleProp, fallbackUrl = "/", toParent = false, children }: BackButtonProps) {
  const router = useRouter();
  const isRtl = useLocale() === "ar";
  const t = useTranslations("Navigation");
  const title = titleProp ?? t("back");
  const Arrow = isRtl ? ArrowRight : ArrowLeft;

  const handleBack = () => {
    const history = siteHistory();
    const steps = history ? stepsBack(history.entries, history.current, toParent ? fallbackUrl : undefined) : !toParent && window.history.length > 1 ? 1 : 0;
    if (steps) window.history.go(-steps);
    else goingBack(() => router.replace(fallbackUrl));
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      data-back
      className={cn(
        "group grid size-11 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground shadow-sm transition duration-150 hover:border-primary/40 hover:bg-muted hover:text-primary-readable active:scale-90 active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      title={title}
      aria-label={title}
    >
      {children ?? (
        <Arrow
          aria-hidden
          size={iconSize}
          strokeWidth={2.4}
          className={cn("transition-transform duration-200 ease-out", isRtl ? "group-hover:translate-x-0.5 group-active:translate-x-1" : "group-hover:-translate-x-0.5 group-active:-translate-x-1")}
        />
      )}
    </button>
  );
}

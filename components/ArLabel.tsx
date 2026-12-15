"use client";

import { useLocale } from "next-intl";
import { labelFor } from "@/lib/labels";

/**
 * A label that comes from Arabic data (book, rite, saint, theme…): its English name where there is one,
 * otherwise the Arabic marked as Arabic, so screen readers switch voice and the text keeps its direction.
 */
export default function ArLabel({ children }: { children: string | null | undefined }) {
  const locale = useLocale();
  if (!children) return null;
  if (locale === "ar") return children;
  const label = labelFor(children, locale);
  return label === children && /[\u0621-\u064A]/.test(label) ? <span lang="ar" dir="rtl">{children}</span> : label;
}

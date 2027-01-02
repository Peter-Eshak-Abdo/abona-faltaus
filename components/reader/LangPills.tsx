"use client";

import { useTranslations } from "next-intl";
import { Columns3, Rows3 } from "lucide-react";
import { TEXT_LANGS, type TextLang, toggleLang } from "./parallel";

/** Which languages are shown; any number of them. The last button: side by side, or one under the other. */
export default function LangPills({
  value,
  onChange,
  columns,
  onColumns,
  available = TEXT_LANGS,
}: {
  value: TextLang[];
  onChange: (next: TextLang[]) => void;
  columns?: boolean;
  onColumns?: (next: boolean) => void;
  available?: readonly TextLang[];
}) {
  const t = useTranslations("Parallel");
  const pill =
    "flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold text-card-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground";
  return (
    <div role="group" aria-label={t("languages")} className="flex flex-wrap items-center gap-2">
      {/* Arabic is named in Arabic in every interface, so it is marked as Arabic for screen readers. */}
      {TEXT_LANGS.filter((l) => available.includes(l)).map((l) => (
        <button key={l} type="button" lang={l === "ar" ? "ar" : undefined} aria-pressed={value.includes(l)} className={pill} onClick={() => onChange(toggleLang(value, l))}>
          {t(l)}
        </button>
      ))}
      {onColumns && value.length > 1 && (
        <button type="button" aria-pressed={Boolean(columns)} aria-label={t("columns")} title={t("columns")} className={`${pill} hidden md:flex`} onClick={() => onColumns(!columns)}>
          {columns ? <Columns3 aria-hidden className="size-4" /> : <Rows3 aria-hidden className="size-4" />}
        </button>
      )}
    </div>
  );
}

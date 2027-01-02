"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { type ParallelRow, type TextLang, textOf } from "./parallel";

const COLS = ["", "", "md:grid-cols-2", "md:grid-cols-3", "md:grid-cols-4"];
const FACE: Record<TextLang, { lang: string; dir: "rtl" | "ltr"; className: string }> = {
  ar: { lang: "ar", dir: "rtl", className: "text-lg leading-loose" },
  cop: { lang: "cop", dir: "ltr", className: "font-coptic text-lg leading-loose" },
  copAr: { lang: "ar", dir: "rtl", className: "text-base leading-loose text-muted-foreground" },
  en: { lang: "en", dir: "ltr", className: "text-base leading-relaxed" },
};

/** The same passage in several languages: one row per passage, so the eye stays on the line. On a phone they follow each other. */
export default function ParallelRows({
  rows,
  langs,
  columns = true,
  onRow,
  activeRow,
  render,
}: {
  rows: ParallelRow[];
  langs: TextLang[];
  columns?: boolean;
  /** A press anywhere on a row (the hymns jump to it). */
  onRow?: (index: number) => void;
  activeRow?: number;
  /** Draws a text in another way (the hymns draw it word by word). */
  render?: (row: ParallelRow, lang: TextLang, index: number) => ReactNode;
}) {
  const t = useTranslations("Parallel");
  return (
    <div className="space-y-4">
      {rows.map((row, i) => {
        const shown = langs.filter((l) => textOf(row, l));
        const missing = langs.includes("cop") && !row.cop;
        return (
          <div
            key={i}
            data-row={i}
            data-active={activeRow === i || undefined}
            onClick={onRow && (() => onRow(i))}
            className={cn(
              "grid gap-x-6 gap-y-2 rounded-xl border-s-2 border-transparent ps-3 data-[active]:border-primary data-[active]:bg-primary/10",
              columns && COLS[shown.length],
              row.answer && "border-accent",
              onRow && "cursor-pointer",
            )}
          >
            {shown.map((l) => (
              <p key={l} lang={FACE[l].lang} dir={FACE[l].dir} className={cn("min-w-0 text-start text-foreground [overflow-wrap:anywhere]", FACE[l].className, row.answer && "font-bold")}>
                {row.n !== undefined && <span className="me-2 text-xs font-bold text-primary-readable">{row.n}</span>}
                {render?.(row, l, i) ?? textOf(row, l)}
              </p>
            ))}
            {missing && shown.length === 0 && <p className="text-sm text-muted-foreground">{t("noCoptic")}</p>}
          </div>
        );
      })}
    </div>
  );
}

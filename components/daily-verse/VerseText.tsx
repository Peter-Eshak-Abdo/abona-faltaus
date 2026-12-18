"use client";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import PillTabs from "@/components/shell/PillTabs";
import { VERSE_LANGS, verseIn, type DailyVerse, type VerseLang } from "@/lib/daily-verse";
import { cn } from "@/lib/utils";

export type VerseView = VerseLang | "all";

/** Starts in the language of the site; the choice lasts for this visit. */
export function useVerseView(): [VerseView, (v: VerseView) => void] {
  const locale = useLocale();
  return useState<VerseView>(locale === "en" || locale === "cop" ? locale : "ar");
}

/** Arabic · English · Coptic (· All): the same reference in each. */
export function VerseLangTabs({ value, onChange, all = true, className }: { value: VerseView; onChange: (v: VerseView) => void; all?: boolean; className?: string }) {
  const t = useTranslations("DailyVerse");
  return (
    <PillTabs<VerseView>
      size="sm"
      label={t("languages")}
      value={value}
      onChange={onChange}
      className={className}
      options={[
        { value: "ar", label: t("langAr") },
        { value: "en", label: t("langEn") },
        { value: "cop", label: t("langCop") },
        ...(all ? [{ value: "all" as const, label: t("langAll") }] : []),
      ]}
    />
  );
}

/** The verse with its reference, in one language or in all three. A retired verse may lack the Coptic: skipped. */
export default function VerseText({ verse, view, textClassName }: { verse: DailyVerse; view: VerseView; textClassName?: string }) {
  const langs = view === "all" ? VERSE_LANGS : [view];
  const shown = langs.map((l) => verseIn(verse, l)).filter((v) => v !== null);
  return (
    <div className="space-y-4">
      {(shown.length ? shown : [verseIn(verse, "ar")!]).map((v) => (
        <figure key={v.lang} data-verse-lang={v.lang}>
          <blockquote
            lang={v.lang}
            dir={v.dir}
            className={cn("break-words text-start leading-loose", v.lang === "cop" ? "font-coptic" : v.lang === "ar" ? "font-naskh" : "font-heading leading-relaxed", textClassName)}
          >
            {v.quoted}
          </blockquote>
          <figcaption lang={v.lang} dir={v.dir} className={cn("mt-2 text-start text-sm font-bold text-primary-readable", v.lang === "cop" && "font-coptic")}>
            ({v.ref})
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

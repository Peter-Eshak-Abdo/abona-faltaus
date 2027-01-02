"use client";
import ArLabel from "@/components/ArLabel";
import { useTranslations } from "next-intl";

import HymnLink from "@/components/hymns/HymnLink";
import type { DeckSection } from "@/lib/liturgies/books";
import type { ReaderPrefs } from "./prefs";

export const sectionAnchor = (id: string) => `lr-${id}`;

const GRID_COLS = ["", "", "lg:grid-cols-2", "lg:grid-cols-3"];

interface Props {
  section: DeckSection;
  prefs: ReaderPrefs;
  /** Render the element id used by the table of contents and position tracking. */
  anchored?: boolean;
  headingLevel?: "h3" | "h4";
  /** The slide to open again when the reader comes back from the page of its hymn: this section, in the book or full screen. */
  slide?: "book" | "flip";
  /** A title that only repeats the deck's name: not shown. */
  repeatedTitle?: string;
}

/** A short label for a section: its own heading, else its opening words. */
export function sectionLabel(section: DeckSection, repeatedTitle?: string): string {
  const title = section.title.arabic.trim();
  if (title && title !== repeatedTitle) return title;
  const first = section.verses.find((v) => v.arabic || v.coptic_arabic);
  const text = (first?.arabic || first?.coptic_arabic || title).replace(/\s+/g, " ").trim();
  return text.length > 48 ? `${text.slice(0, 46)}…` : text;
}

/**
 * One section of a service: who says it (a cue that stays visible while the section scrolls), its title and
 * rubric, then the verses in up to three parallel columns. On phones the columns stack in the order they
 * are sung (Coptic, its pronunciation in Arabic letters, the Arabic meaning); from lg they sit side by
 * side like the church's projector slides (Arabic on the right, Coptic on the left).
 */
export default function Section({ section, prefs, anchored = false, headingLevel = "h3", repeatedTitle, slide }: Props) {
  const t = useTranslations("Reader");
  const Heading = headingLevel;
  const has = {
    arabic: prefs.arabic && section.verses.some((v) => v.arabic),
    translit: prefs.translit && section.verses.some((v) => v.coptic_arabic),
    coptic: prefs.coptic && section.verses.some((v) => v.coptic),
  };
  const columns = Number(has.arabic) + Number(has.translit) + Number(has.coptic);
  const mine = prefs.myRole !== null && prefs.myRole === section.speaker;
  const titleId = anchored ? `${sectionAnchor(section.id)}-t` : undefined;
  const rawTitle = section.title.arabic.trim();
  const title = rawTitle === repeatedTitle ? "" : rawTitle;

  return (
    <section
      id={anchored ? sectionAnchor(section.id) : undefined}
      data-section={section.id}
      data-place={rawTitle || undefined}
      data-role={section.speaker}
      aria-labelledby={title ? titleId : undefined}
      className={`relative my-3 scroll-mt-32 rounded-xl border-s-4 border-[var(--role)] bg-[var(--role-bg)] px-4 pb-4 pt-2 lg:px-6 ${
        mine ? "ring-2 ring-[var(--role)] ring-offset-2 ring-offset-background" : ""
      }`}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {section.speaker !== "all" && (
          <span className="lr-cue rounded-full bg-[var(--lr-paper)] px-3 py-0.5 text-sm font-bold text-[color:var(--role)] shadow-sm">
            {t(`roles.${section.speaker}`)}
            {mine && <span className="ms-1 font-normal">{t("yourRole")}</span>}
          </span>
        )}
        {title && (
          <Heading id={titleId} className="font-naskh text-lg font-bold leading-relaxed text-foreground">
            <ArLabel>{title}</ArLabel>
          </Heading>
        )}
      </div>
      {section.rubric?.arabic && (
        <p lang="ar" dir="rtl" className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{section.rubric.arabic}</p>
      )}

      <HymnLink section={section} slide={slide ? section.id : null} flip={slide === "flip"} />
      {columns === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{t("hiddenText")}</p>
      ) : (
        <div className="mt-2 space-y-3">
          {section.verses.map((v, i) => (
            <div key={i} dir="rtl" className={`grid gap-x-6 gap-y-1 ${GRID_COLS[columns]}`}>
              {has.arabic &&
                (v.arabic ? (
                  <p lang="ar" dir="rtl" className="lr-ar order-3 whitespace-pre-line font-naskh text-foreground lg:order-1">{v.arabic}</p>
                ) : (
                  <span aria-hidden className="hidden lg:order-1 lg:block" />
                ))}
              {has.translit &&
                (v.coptic_arabic ? (
                  <p lang="ar" dir="rtl" className="lr-tr order-2 whitespace-pre-line text-muted-foreground lg:order-2">{v.coptic_arabic}</p>
                ) : (
                  <span aria-hidden className="hidden lg:order-2 lg:block" />
                ))}
              {has.coptic &&
                (v.coptic ? (
                  <p lang="cop" dir="ltr" className="lr-cop order-1 whitespace-pre-line text-start font-coptic text-foreground lg:order-3">
                    {v.coptic}
                  </p>
                ) : (
                  <span aria-hidden className="hidden lg:order-3 lg:block" />
                ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

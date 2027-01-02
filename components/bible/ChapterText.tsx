"use client";

import { Fragment } from "react";
import { useTranslations } from "next-intl";
import { Heart } from "lucide-react";
import type { BibleLang, VerseObj } from "@/lib/bible-utils";
import { BIBLE_TEXTS, type BibleLayout } from "@/lib/bible-reader";
import type { BibleLook, HighlightColour } from "@/lib/bible-look";
import type { HeadingLang } from "@/lib/bible-headings";
import { cn } from "@/lib/utils";

export interface Verse {
  n: number;
  ar?: VerseObj;
  en?: VerseObj;
  cop?: VerseObj;
}

/** The texts of a chapter, matched by verse number. */
export function pairVerses(texts: Partial<Record<BibleLang, readonly VerseObj[]>>): Verse[] {
  const all = new Map<number, Verse>();
  for (const lang of BIBLE_TEXTS) for (const v of texts[lang] ?? []) all.set(v.verse, { ...all.get(v.verse), n: v.verse, [lang]: v });
  return [...all.values()].sort((a, b) => a.n - b.n);
}

const NUMBER: Record<BibleLook["numbers"], string> = {
  inline: "align-middle",
  raised: "align-super text-[0.5em]",
  badge: "size-[1.9em] min-w-0 border border-current align-middle",
  hidden: "sr-only focus:not-sr-only",
};
const NO_TITLES = new Map<number, string>();
const NO_COLOURS = new Map<number, HighlightColour>();

const textOf = (v: VerseObj) => v.text_vocalized || v.text_plain;

/**
 * The verses. The number of a verse is a button: it selects the verse and opens its actions (copy, share,
 * favourite, listen, ask); a click on the text does the same.
 */
export default function ChapterText({
  verses,
  layout,
  selected,
  favourites,
  onToggle,
  numbers = "inline",
  titles,
  colours = NO_COLOURS,
}: {
  verses: Verse[];
  layout: BibleLayout;
  selected: ReadonlySet<number>;
  favourites: ReadonlySet<number>;
  /** `range`: everything between the verse that was chosen last and this one (Shift + click). */
  onToggle: (n: number, range?: boolean) => void;
  numbers?: BibleLook["numbers"];
  /** Titles of the sections, by the verse they stand before. */
  titles?: Partial<Record<HeadingLang, ReadonlyMap<number, string>>>;
  colours?: ReadonlyMap<number, HighlightColour>;
}) {
  const tx = useTranslations("BibleUi");
  const present = BIBLE_TEXTS.filter((lang) => verses.some((v) => v[lang]));
  const parallel = present.length > 1;

  const click = (n: number, e: { shiftKey: boolean }) => {
    if (e.shiftKey) window.getSelection()?.removeAllRanges(); // Shift + click marks text as well
    else if (window.getSelection()?.toString()) return; // the reader is marking text with the mouse
    onToggle(n, e.shiftKey);
  };
  const titleLangs = (["ar", "en"] as const).filter((l) => titles?.[l] && present.includes(l));
  // The Coptic has no titles of its own: the page shows those it was given.
  const shownTitles = titleLangs.length ? titleLangs : (["ar", "en"] as const).filter((l) => titles?.[l]).slice(0, 1);
  const heading = (n: number) => {
    const here = shownTitles.flatMap((l) => ((titles?.[l] ?? NO_TITLES).get(n) ? [[l, titles![l]!.get(n)!] as const] : []));
    if (!here.length) return null;
    return (
      <div data-heading={n} className={cn("mb-2 mt-6 grid gap-x-6 first:mt-0", here.length > 1 && "md:grid-cols-2")}>
        {here.map(([l, title]) => (
          <h2 key={l} lang={l} dir={l === "ar" ? "rtl" : "ltr"} className={cn("font-heading text-[0.8em] font-bold leading-snug text-primary-readable", l === "en" && "bible-en")}>
            {title}
          </h2>
        ))}
      </div>
    );
  };
  const tone = (n: number) =>
    cn(colours.has(n) && `verse-mark verse-mark-${colours.get(n)}`, "cursor-pointer rounded-lg transition-colors", selected.has(n) ? "bg-primary/15 ring-1 ring-ring" : favourites.has(n) ? "bg-primary/5" : "hover:bg-muted/60");
  const number = (n: number, className?: string) => (
    <button
      type="button"
      dir="ltr"
      aria-pressed={selected.has(n)}
      aria-label={tx("verseActions", { n })}
      onClick={(e) => {
        e.stopPropagation();
        onToggle(n, e.shiftKey);
      }}
      className={cn(
        "relative inline-flex min-w-7 select-none items-center justify-center gap-0.5 rounded-full px-1 font-sans text-[0.6em] font-bold leading-none text-primary-readable after:absolute after:-inset-2 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        NUMBER[numbers],
        className,
      )}
    >
      {n}
      {favourites.has(n) && <Heart aria-hidden className="size-[0.8em] fill-current" />}
    </button>
  );
  const text = (lang: BibleLang, v: VerseObj) =>
    lang === "cop" && v.text_plain ? (
      <span lang="cop" dir="ltr" className="bible-cop font-coptic">
        {v.last && <span className="me-1 font-sans text-[0.6em] font-bold text-muted-foreground">{`${v.verse}-${v.last}`}</span>}
        {textOf(v)}
      </span>
    ) : lang === "en" ? (
      <span lang="en" dir="ltr" className="bible-en">
        {v.title && <em className="me-2 text-[0.85em] text-muted-foreground">{v.title}</em>}
        {textOf(v)}
      </span>
    ) : (
      <span lang="ar" dir="rtl" className={cn("bible-ar", lang === "cop" && "text-[0.75em] text-muted-foreground")}>
        {textOf(v)}
      </span>
    );

  if (parallel) {
    const [first, ...others] = present;
    return (
      <div className="divide-y divide-border">
        {verses.map((v) => (
          <Fragment key={v.n}>
          {heading(v.n)}
          <div
            id={`verse-${v.n}`}
            dir={first === "ar" ? "rtl" : "ltr"}
            onClick={(e) => click(v.n, e)}
            className={cn("grid scroll-mt-40 gap-x-6 gap-y-2 px-1 py-3", present.length === 2 ? "md:grid-cols-2" : "lg:grid-cols-3", tone(v.n))}
          >
            <p className="min-w-0 text-start">
              {number(v.n, "me-1")}
              {v[first] && text(first, v[first])}
            </p>
            {others.map((lang) => (
              <p key={lang} dir="ltr" className="min-w-0 break-words text-start text-[0.88em] leading-loose text-muted-foreground">
                {v[lang] && text(lang, v[lang])}
              </p>
            ))}
          </div>
          </Fragment>
        ))}
      </div>
    );
  }

  const only = present[0];
  const dir = only === "ar" ? "rtl" : "ltr";
  const body = (v: Verse) => {
    const one = v[only];
    return one ? text(only, one) : null;
  };
  if (layout === "verses") {
    return (
      <div dir={dir} className="space-y-1">
        {verses.map((v) => (
          <Fragment key={v.n}>
            {heading(v.n)}
            <p id={`verse-${v.n}`} onClick={(e) => click(v.n, e)} className={cn("scroll-mt-40 px-2 py-1 text-start", tone(v.n))}>
              {number(v.n, "me-1")}
              {body(v)}
            </p>
          </Fragment>
        ))}
      </div>
    );
  }
  // Running text, in one paragraph per section.
  const sections: Verse[][] = [];
  for (const v of verses) {
    if (!sections.length || shownTitles.some((l) => titles?.[l]?.has(v.n))) sections.push([]);
    sections[sections.length - 1].push(v);
  }
  return (
    <div dir={dir}>
      {sections.map((part) => (
        <Fragment key={part[0].n}>
          {heading(part[0].n)}
          <p className={dir === "rtl" ? "text-justify" : "text-start"}>
            {part.map((v) => (
              <span key={v.n} id={`verse-${v.n}`} onClick={(e) => click(v.n, e)} className={cn("scroll-mt-40 box-decoration-clone px-0.5 py-0.5", tone(v.n))}>
                {number(v.n)} {body(v)}{" "}
              </span>
            ))}
          </p>
        </Fragment>
      ))}
    </div>
  );
}

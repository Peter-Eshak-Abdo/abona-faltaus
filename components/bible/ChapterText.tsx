"use client";

import { useTranslations } from "next-intl";
import { Heart } from "lucide-react";
import type { VerseObj } from "@/lib/bible-utils";
import type { BibleLayout } from "@/lib/bible-reader";
import { cn } from "@/lib/utils";

export interface Verse {
  n: number;
  ar?: VerseObj;
  cop?: VerseObj;
}

/** Both texts of a chapter, matched by verse number. */
export function pairVerses(ar: readonly VerseObj[], cop: readonly VerseObj[]): Verse[] {
  const all = new Map<number, Verse>();
  for (const v of ar) all.set(v.verse, { n: v.verse, ar: v });
  for (const v of cop) all.set(v.verse, { ...all.get(v.verse), n: v.verse, cop: v });
  return [...all.values()].sort((a, b) => a.n - b.n);
}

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
}: {
  verses: Verse[];
  layout: BibleLayout;
  selected: ReadonlySet<number>;
  favourites: ReadonlySet<number>;
  onToggle: (n: number) => void;
}) {
  const tx = useTranslations("BibleUi");
  const parallel = verses.some((v) => v.ar) && verses.some((v) => v.cop);

  const click = (n: number) => {
    if (!window.getSelection()?.toString()) onToggle(n); // the reader is marking text with the mouse
  };
  const tone = (n: number) =>
    cn("cursor-pointer rounded-lg transition-colors", selected.has(n) ? "bg-primary/15 ring-1 ring-ring" : favourites.has(n) ? "bg-primary/5" : "hover:bg-muted/60");
  const number = (n: number, className?: string) => (
    <button
      type="button"
      dir="ltr"
      aria-pressed={selected.has(n)}
      aria-label={tx("verseActions", { n })}
      onClick={(e) => {
        e.stopPropagation();
        onToggle(n);
      }}
      className={cn(
        "relative inline-flex min-w-7 select-none items-center justify-center gap-0.5 rounded-full px-1 align-middle font-sans text-[0.6em] font-bold leading-none text-primary-readable after:absolute after:-inset-2 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      {n}
      {favourites.has(n) && <Heart aria-hidden className="size-[0.8em] fill-current" />}
    </button>
  );
  const arabic = (v: VerseObj) => (
    <span lang="ar" dir="rtl">
      {textOf(v)}
    </span>
  );
  const coptic = (v: VerseObj) =>
    v.text_plain ? (
      <span lang="cop" dir="ltr" className="font-coptic">
        {textOf(v)}
      </span>
    ) : (
      <span lang="ar" dir="rtl" className="text-[0.75em] text-muted-foreground">
        {textOf(v)}
      </span>
    );

  if (parallel) {
    return (
      <div className="divide-y divide-border">
        {verses.map((v) => (
          <div key={v.n} id={`verse-${v.n}`} onClick={() => click(v.n)} className={cn("grid scroll-mt-40 gap-x-6 gap-y-1 px-1 py-3 md:grid-cols-2", tone(v.n))}>
            <p dir="rtl" className="text-start">
              {number(v.n, "me-1")}
              {v.ar && arabic(v.ar)}
            </p>
            <p dir="ltr" className="text-start text-[0.92em] text-muted-foreground">
              {v.cop && coptic(v.cop)}
            </p>
          </div>
        ))}
      </div>
    );
  }

  const dir = verses.some((v) => v.ar) ? "rtl" : "ltr";
  const body = (v: Verse) => (v.ar ? arabic(v.ar) : v.cop ? coptic(v.cop) : null);
  if (layout === "verses") {
    return (
      <div dir={dir} className="space-y-1">
        {verses.map((v) => (
          <p key={v.n} id={`verse-${v.n}`} onClick={() => click(v.n)} className={cn("scroll-mt-40 px-2 py-1 text-start", tone(v.n))}>
            {number(v.n, "me-1")}
            {body(v)}
          </p>
        ))}
      </div>
    );
  }
  return (
    <p dir={dir} className="text-justify">
      {verses.map((v) => (
        <span key={v.n} id={`verse-${v.n}`} onClick={() => click(v.n)} className={cn("scroll-mt-40 box-decoration-clone px-0.5 py-0.5", tone(v.n))}>
          {number(v.n)} {body(v)}{" "}
        </span>
      ))}
    </p>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { LocateFixed } from "lucide-react";
import { useTranslations } from "next-intl";
import ParallelRows from "@/components/reader/ParallelRows";
import type { TextLang } from "@/components/reader/parallel";
import { type Hymn, type Position, sameWord, timeOf, type Timing, wordsOf } from "@/lib/hymns";
import { cn } from "@/lib/utils";

/**
 * The words of a hymn in the chosen languages. What is sung now is lit: the whole phrase in every language and, in a hymn timed
 * word by word, the Coptic word itself and its pronunciation. The words of the translations stand in another order than the
 * Coptic, so their phrase is lit and never a word. A press on any word goes there and plays.
 */
export default function Lyrics({ hymn, timing, langs, columns, position, now, onSeek, className }: {
  hymn: Hymn;
  timing: Timing | undefined;
  langs: TextLang[];
  columns: boolean;
  position: Position | null;
  /** Milliseconds. */
  now: number;
  onSeek: (seconds: number) => void;
  className?: string;
}) {
  const t = useTranslations("HymnPlayer");
  const box = useRef<HTMLDivElement>(null);
  const [follow, setFollow] = useState(true);
  const row = position?.row ?? null;

  // The sung phrase is kept in the middle, until the reader scrolls by hand.
  useEffect(() => {
    const scroller = box.current;
    const line = row === null ? null : scroller?.querySelector<HTMLElement>(`[data-row="${row}"]`);
    if (!follow || !scroller || !line) return;
    const top = line.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollTo({ top: top - (scroller.clientHeight - line.offsetHeight) / 2, behavior: calm ? "auto" : "smooth" });
  }, [row, follow, langs, columns]);

  const go = (r: number, word: number) => {
    const ms = timeOf(hymn.rows, timing, r, word, now);
    if (ms === null) return;
    setFollow(true);
    onSeek(ms / 1000);
  };

  return (
    <div className={cn("relative flex min-h-0 flex-1 flex-col", className)}>
      <div ref={box} data-testid="hymn-lyrics" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-4" onWheel={() => setFollow(false)} onTouchMove={() => setFollow(false)}>
        <ParallelRows
          rows={hymn.rows.map((r) => ({ ar: r.ar, en: r.en, cop: r.cop, copAr: r.copAr }))}
          langs={langs}
          columns={columns}
          activeRow={row ?? undefined}
          render={(_, lang, r) => {
            const words = wordsOf(hymn.rows[r][lang]);
            const coptic = wordsOf(hymn.rows[r].cop).length;
            const bySound = lang === "cop" || lang === "copAr";
            const lit = position?.row === r && position.word !== null && bySound ? sameWord(position.word, coptic, words.length) : null;
            return (
              <>
                {timing && lang === langs[0] && (
                  // The words are for the finger and the mouse; this one is for the keyboard.
                  <button type="button" className="sr-only focus:not-sr-only focus:me-2 focus:rounded-full focus:bg-primary focus:px-3 focus:text-sm focus:text-primary-foreground" onClick={() => go(r, 0)}>
                    {t("playFromPhrase", { n: r + 1 })}
                  </button>
                )}
                {words.map((w, i) => (
                  <span key={i}>
                    <span
                      data-word={i}
                      data-lit={lit === i || undefined}
                      className={cn("hymn-word", timing && "cursor-pointer")}
                      onClick={timing && (() => go(r, sameWord(i, words.length, coptic)))}
                    >
                      {w}
                    </span>{" "}
                  </span>
                ))}
                {hymn.rows[r].times && <span className="text-sm text-muted-foreground">(×{hymn.rows[r].times})</span>}
              </>
            );
          }}
        />
        {hymn.note && (
          <div className="mt-6 space-y-2 rounded-xl bg-muted p-3 text-sm leading-relaxed">
            {langs.some((l) => l !== "en") && <p lang="ar" dir="rtl">{hymn.note.ar}</p>}
            {langs.includes("en") && <p lang="en" dir="ltr">{hymn.note.en}</p>}
          </div>
        )}
        {langs.includes("en") && <p className="mt-4 text-xs text-muted-foreground">{hymn.enFrom === "site" ? t("enOurs") : t("enFrom", { source: hymn.enFrom === "kjv" ? "King James Version" : hymn.enFrom })}</p>}
      </div>
      {!follow && row !== null && (
        <button type="button" onClick={() => setFollow(true)} className="absolute bottom-3 start-1/2 flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground shadow-sm ltr:-translate-x-1/2 rtl:translate-x-1/2">
          <LocateFixed aria-hidden className="size-4" /> {t("follow")}
        </button>
      )}
    </div>
  );
}

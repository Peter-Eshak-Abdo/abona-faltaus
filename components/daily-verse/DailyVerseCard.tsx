"use client";
import { Skeleton } from "@/components/ui/skeleton";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "@/lib/toast";
import { Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, ImageDown, RotateCcw, Share2 } from "lucide-react";
import { Link } from "@/i18n/navigation";
import VerseText, { useVerseView, VerseLangTabs } from "@/components/daily-verse/VerseText";
import StudioDialog from "@/components/studio/StudioDialog";
import TtsControls from "@/components/audio/TtsControls";
import { dayNumberToIso, pickDailyVerse, VERSE_LANGS, verseIn, verseShareText, verseSpeech } from "@/lib/daily-verse";
import { useCairoDay, useDailyVersePool } from "@/lib/use-daily-verse";
import { useStoredState } from "@/lib/use-stored-state";
import { shareOrCopy } from "@/lib/share";
import { cn } from "@/lib/utils";

const NO_IDS: string[] = [];
export const BOOKMARKS_KEY = "daily_verse_bookmarks";
const MAX_BACK = 365;

function formatDay(day: number, locale: string): string {
  const d = new Date(`${dayNumberToIso(day)}T12:00:00Z`);
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(d);
}

/**
 * Verse of the Day with day navigation, Share (Web Share → copy), Listen (neural read-aloud) and Save.
 * `initialOffset` comes from a shared link (?d=YYYY-MM-DD).
 */
export default function DailyVerseCard({ initialOffset = 0, className }: { initialOffset?: number; className?: string }) {
  const t = useTranslations("DailyVerse");
  const locale = useLocale();
  const today = useCairoDay();
  const { pool, failed, retry } = useDailyVersePool();
  const [offset, setOffset] = useState(Math.max(-MAX_BACK, Math.min(0, initialOffset)));
  const [saved, setSaved] = useStoredState<string[]>(BOOKMARKS_KEY, NO_IDS);
  const [view, setView] = useVerseView();
  const [picture, setPicture] = useState(false);
  const day = today + offset;
  const verse = pool ? pickDailyVerse(pool, day) : null;
  const isSaved = !!verse && Array.isArray(saved) && saved.includes(verse.id);

  const onShare = async () => {
    if (!verse) return;
    const url = `${window.location.origin}${locale === "ar" ? "" : `/${locale}`}/daily-verse?d=${dayNumberToIso(day)}`;
    const outcome = await shareOrCopy({ title: t("title"), text: verseShareText(verse, view), url });
    if (outcome === "copied") toast.success(t("copied"));
    else if (outcome === "failed") toast.error(t("copyFailed"));
  };

  const toggleSave = () => {
    if (!verse) return;
    setSaved((prev) => {
      const list = Array.isArray(prev) ? prev : [];
      return list.includes(verse.id) ? list.filter((id) => id !== verse.id) : [verse.id, ...list].slice(0, 500);
    });
  };

  const nav = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-border bg-card text-card-foreground hover:bg-muted disabled:opacity-40";
  const action = "inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold text-card-foreground hover:bg-muted";
  const Prev = locale === "ar" ? ChevronRight : ChevronLeft;
  const Next = locale === "ar" ? ChevronLeft : ChevronRight;

  return (
    <section aria-labelledby="daily-verse-title" className={cn("rounded-3xl border border-border bg-card/90 p-4 text-card-foreground shadow-sm sm:p-6", className)}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={nav} onClick={() => setOffset((o) => Math.max(-MAX_BACK, o - 1))} disabled={offset <= -MAX_BACK} aria-label={t("previousDay")}>
          <Prev size={20} aria-hidden />
        </button>
        <div className="text-center">
          <h2 id="daily-verse-title" className="text-lg font-black text-primary">
            {offset === 0 ? t("title") : t("dayOf", { date: formatDay(day, locale) })}
          </h2>
          <p className="text-xs text-muted-foreground">{formatDay(day, locale)}</p>
        </div>
        <button type="button" className={nav} onClick={() => setOffset((o) => Math.min(0, o + 1))} disabled={offset >= 0} aria-label={t("nextDay")}>
          <Next size={20} aria-hidden />
        </button>
      </div>

      <VerseLangTabs value={view} onChange={setView} className="mx-auto mt-4" />

      <div className="mt-4 min-h-32" aria-live="polite" aria-busy={!verse && !failed}>
        {failed ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <p className="text-sm text-muted-foreground">{t("loadError")}</p>
            <button type="button" className={action} onClick={retry}>
              <RotateCcw size={14} aria-hidden /> {t("retry")}
            </button>
          </div>
        ) : !verse ? (
          <div className="space-y-3 py-2" aria-hidden>
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-5/6" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        ) : (
          <VerseText verse={verse} view={view} textClassName="text-xl sm:text-2xl" />
        )}
      </div>

      {verse && (
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={action} onClick={onShare}>
              <Share2 size={16} aria-hidden /> {t("share")}
            </button>
            <button type="button" className={action} onClick={() => setPicture(true)}>
              <ImageDown size={16} aria-hidden /> {t("picture")}
            </button>
            <button type="button" className={action} onClick={toggleSave} aria-pressed={isSaved} aria-label={isSaved ? t("unsave") : t("save")}>
              {isSaved ? <BookmarkCheck size={16} aria-hidden /> : <Bookmark size={16} aria-hidden />} {isSaved ? t("saved") : t("save")}
            </button>
            {offset !== 0 && (
              <button type="button" className={action} onClick={() => setOffset(0)}>
                {t("backToToday")}
              </button>
            )}
          </div>
          <TtsControls {...verseSpeech(verse, view)} id={`verse:${verse.id}`} />
        </div>
      )}
      {picture && verse && (
        <StudioDialog
          fileName="verse"
          texts={(view === "all" ? VERSE_LANGS : [view]).flatMap((l) => {
            const v = verseIn(verse, l);
            return v ? [{ lang: v.lang, text: v.quoted, ref: v.ref }] : [];
          })}
          onClose={() => setPicture(false)}
        />
      )}
    </section>
  );
}

/** The saved verses, newest first (resolved against the pool; unknown ids are skipped). */
export function SavedVerses() {
  const t = useTranslations("DailyVerse");
  const { pool } = useDailyVersePool();
  const [saved] = useStoredState<string[]>(BOOKMARKS_KEY, NO_IDS);
  const [view] = useVerseView();
  const all = pool ? [...pool, ...(pool.retired ?? [])] : [];
  const list = Array.isArray(saved) ? saved.map((id) => all.find((v) => v.id === id)).filter((v) => v !== undefined) : [];
  return (
    <section aria-labelledby="saved-verses-title" className="rounded-3xl border border-border bg-card/80 p-4 sm:p-6">
      <h2 id="saved-verses-title" className="text-base font-black">
        {t("savedTitle")}
      </h2>
      {list.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{t("savedEmpty")}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {list.map((v) => (
            <li key={v.id} className="rounded-2xl bg-muted/60 p-3">
              <VerseText verse={v} view={view} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function DailyVerseLink({ className }: { className?: string }) {
  const t = useTranslations("DailyVerse");
  return (
    <Link href="/daily-verse" className={cn("text-xs font-bold text-primary underline-offset-4 hover:underline", className)}>
      {t("more")}
    </Link>
  );
}

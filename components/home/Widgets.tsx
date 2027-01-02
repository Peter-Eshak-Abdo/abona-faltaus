"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { BookHeart, ChevronDown, Quote, Sun } from "lucide-react";
import { SurfaceCard } from "@/components/shell/PageShell";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import VerseText, { useVerseView, VerseLangTabs } from "@/components/daily-verse/VerseText";
import { QuoteText } from "@/components/daily-verse/QuoteCard";
import { pickQuote, quoteTurn } from "@/lib/fathers-quotes";
import { useFathersQuotes } from "@/lib/use-fathers-quotes";
import { HOURS, prayerAt } from "@/lib/agpeya-hours";
import { pickDailyVerse } from "@/lib/daily-verse";
import { useCairoDay, useDailyVersePool } from "@/lib/use-daily-verse";
import { cn } from "@/lib/utils";

function subscribeMinute(onChange: () => void) {
  const id = setInterval(onChange, 60_000);
  return () => clearInterval(id);
}

function CardTitle({ icon, children, href, action, label }: { icon: React.ReactNode; children: React.ReactNode; href: string; action: string; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary-readable [&_svg]:size-5">
        {icon}
      </span>
      <h2 className="font-heading min-w-0 flex-1 text-base font-bold leading-snug">{children}</h2>
      <Link
        href={href}
        aria-label={label}
        className="flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-sm font-bold text-primary-readable hover:bg-muted"
      >
        {action}
      </Link>
    </div>
  );
}

/** The seven hours of the Agpeya with the present one marked: a strip on phones, a list on laptops. */
export function PrayerHoursCard() {
  const t = useTranslations("Home");
  const active = useSyncExternalStore(
    subscribeMinute,
    () => prayerAt(new Date().getHours()),
    () => null,
  );
  const strip = useRef<HTMLUListElement>(null);

  // On phones the strip scrolls sideways: centre the present hour in it (without moving the page).
  useEffect(() => {
    const list = strip.current;
    const chip = list?.querySelector<HTMLElement>('[aria-current="time"]');
    if (!list || !chip) return;
    const frame = requestAnimationFrame(() => {
      const offset = chip.getBoundingClientRect().left - list.getBoundingClientRect().left;
      list.scrollTo({ left: list.scrollLeft + offset - (list.clientWidth - chip.offsetWidth) / 2 });
    });
    return () => cancelAnimationFrame(frame);
  }, [active]);

  return (
    <SurfaceCard className="min-w-0 self-stretch p-3 sm:p-4 xl:self-center">
      <CardTitle icon={<Sun />} href="/agpeya" action={t("openPrayer")} label={`${t("openPrayer")}: ${t("prayerTimes")}`}>
        {t("prayerTimes")}
      </CardTitle>
      <ul ref={strip} className="scrollbar-none mt-2 flex gap-2 overflow-x-auto p-0.5 md:flex-col md:gap-0.5">
        {HOURS.map((h) => {
          const now = active === h.id;
          return (
            <li key={h.id} className="shrink-0">
              <Link
                href="/agpeya"
                aria-current={now ? "time" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-between gap-3 whitespace-nowrap rounded-xl px-3 text-sm font-bold transition-colors",
                  now ? "bg-primary text-primary-foreground" : "bg-muted text-foreground hover:bg-secondary md:bg-transparent",
                )}
              >
                <span>{t(`agpeyaHours.${h.id}`)}</span>
                <span className={cn("hidden text-xs font-medium tabular-nums md:inline", now ? "" : "text-muted-foreground")}>{now ? t("currentHour") : h.time}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </SurfaceCard>
  );
}

/** Verse of the Day: the same verse for everyone today (Cairo date), from the offline pool. */
export function DailyVerseCard() {
  const t = useTranslations("Home");
  const today = useCairoDay();
  const { pool } = useDailyVersePool();
  const [view, setView] = useVerseView();
  const verse = pool ? pickDailyVerse(pool, today) : null;
  return (
    <SurfaceCard className="min-w-0 p-3 sm:p-4">
      <CardTitle icon={<BookHeart />} href="/daily-verse" action={t("dailyVerseMore")} label={`${t("dailyVerseMore")}: ${t("dailyVerse")}`}>
        {t("dailyVerse")}
      </CardTitle>
      {/* Three lines are reserved, so the card keeps its height when the verse arrives. */}
      <div className="mt-2 min-h-32">
        {verse ? (
          <>
            <VerseText verse={verse} view={view} textClassName="line-clamp-5 text-lg font-bold" />
            <VerseLangTabs value={view} onChange={setView} all={false} className="mt-3" />
          </>
        ) : (
          <div aria-hidden className="grid gap-3 pt-2">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-11/12" />
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-24" />
          </div>
        )}
      </div>
    </SurfaceCard>
  );
}

/** The saying of the Fathers sent as a notification now (a block readers can add on /customize). */
export function QuoteOfDayCard() {
  const t = useTranslations("Quotes");
  const tHome = useTranslations("Home");
  const day = useCairoDay();
  const { quotes } = useFathersQuotes();
  const quote = quotes && pickQuote(quotes, Math.max(day * 2, quoteTurn()));
  return (
    <SurfaceCard className="min-w-0 p-3 sm:p-4">
      <CardTitle icon={<Quote />} href="/daily-verse#quote" action={tHome("dailyVerseMore")} label={`${tHome("dailyVerseMore")}: ${t("title")}`}>
        {t("title")}
      </CardTitle>
      <div className="mt-2 min-h-24">{quote ? <QuoteText quote={quote} className="text-lg font-bold" /> : <Skeleton aria-hidden className="h-20 w-full" />}</div>
    </SurfaceCard>
  );
}

/** A block the reader keeps closed: its title opens it. */
export function FoldedBlock({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="space-y-3">
      <h2>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)} className="flex min-h-12 w-full items-center gap-2 rounded-2xl border border-border bg-card px-4 text-start font-bold text-card-foreground hover:bg-muted">
          <span className="flex-1">{title}</span>
          <ChevronDown aria-hidden className={cn("size-5 transition-transform", open && "rotate-180")} />
        </button>
      </h2>
      <div id={id}>{open && children}</div>
    </div>
  );
}

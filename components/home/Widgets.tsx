"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { BookHeart, Sun } from "lucide-react";
import { SurfaceCard } from "@/components/shell/PageShell";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import VerseText, { useVerseView, VerseLangTabs } from "@/components/daily-verse/VerseText";
import { pickDailyVerse } from "@/lib/daily-verse";
import { useCairoDay, useDailyVersePool } from "@/lib/use-daily-verse";
import { cn } from "@/lib/utils";

const HOURS = [
  { id: "baker", from: 6, time: "06:00" },
  { id: "third", from: 9, time: "09:00" },
  { id: "sixth", from: 12, time: "12:00" },
  { id: "ninth", from: 15, time: "15:00" },
  { id: "sunset", from: 17, time: "17:00" },
  { id: "sleep", from: 18, time: "18:00" },
  { id: "midnight", from: 21, time: "21:00" },
] as const;

/** The Agpeya hour at a given hour of the clock (before 6 it is still Midnight). */
export function prayerAt(hour: number): (typeof HOURS)[number]["id"] {
  return HOURS.findLast((h) => hour >= h.from)?.id ?? "midnight";
}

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

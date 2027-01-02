"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import dynamicImport from "next/dynamic";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { ChevronLeft, LogIn, Trophy } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { Link } from "@/i18n/navigation";
import ContinueReading from "@/components/home/ContinueReading";
import { DailyVerseCard, FoldedBlock, PrayerHoursCard, QuoteOfDayCard } from "@/components/home/Widgets";
import UserGreeting from "@/components/home/UserGreeting";
import LiturgicalSeasonBadge from "@/components/liturgical/LiturgicalSeasonBadge";
import ReviewsShowcase from "@/components/reviews/ReviewsShowcase";
import { SurfaceCard } from "@/components/shell/PageShell";
import SiteMenu from "@/components/shell/SiteMenu";
import { HOME_BLOCKS, isUsualHome, RING_ROOM, type HomeBlock } from "@/lib/layout-prefs";
import { INFO_LINKS, SETTINGS_SECTION } from "@/lib/site-sections";
import { useLayout } from "@/lib/use-layout";
import { supabase } from "@/lib/supabase";
import { useStoredState } from "@/lib/use-stored-state";

const QuietCorner = dynamicImport(() => import("./MysteriousExperience").then((m) => m.MysteriousExperience), { ssr: false });
const ServantOnboardingTour = dynamicImport(() => import("./ServantOnboardingTour"), { ssr: false });

function parseQuizLevel(raw: string): number {
  const level = (JSON.parse(raw) as { currentLevel?: unknown } | null)?.currentLevel;
  return typeof level === "number" && level > 0 ? level : 1;
}

/**
 * The home page is one flow: nothing is positioned over anything else, so the name, the season, the
 * greeting and the cards can never collide whatever the screen, the language or the text size. On a wide
 * screen the sections form a wheel around the eagle (`.home-wheel`, pure CSS); elsewhere they are a grid.
 */
export default function HomeClient() {
  const t = useTranslations("Home");
  const tShell = useTranslations("Shell");
  const tCommon = useTranslations("Common");
  const [user, setUser] = useState<User | null>(null);
  const { home, homeSections } = useLayout();
  const [authKnown, setAuthKnown] = useState(false);
  const [quizLevel] = useStoredState<number>("church_quiz_user_profile", 1, { parse: parseQuizLevel });

  useEffect(() => {
    let alive = true;
    void supabase.auth
      .getSession()
      .then(({ data }) => alive && setUser(data.session?.user ?? null))
      .catch(() => undefined)
      .finally(() => alive && setAuthKnown(true));
    // Returning from Google: the session arrives in the URL hash.
    if (!window.location.hash) return () => void (alive = false);
    const { data } = supabase.auth.onAuthStateChange((event: string, session) => {
      if (event === "SIGNED_IN") {
        setUser(session?.user ?? null);
        window.history.replaceState(null, "", window.location.pathname);
      }
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const emblem = (className: string) => (
    <Image
      src="/images/logo.webp"
      alt=""
      width={224}
      height={224}
      sizes="224px"
      priority
      className={`rounded-full border-2 border-border shadow-lg ${className}`}
    />
  );
  const eagle = (className: string) => (
    <Image src="/images/eagle.webp" alt="" width={56} height={37} sizes="56px" className={`hidden h-auto w-14 shrink-0 xl:block ${className}`} />
  );

  const blocks: Record<HomeBlock, ReactNode> = {
    h: <PrayerHoursCard />,
    v: <DailyVerseCard />,
    q: <QuoteOfDayCard />,
    c: <ContinueReading />,
    z: (
      <Link href="/exam/individual-questions" className="group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <SurfaceCard className="flex items-center gap-3 p-3 transition-colors group-hover:bg-muted sm:p-3">
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary-readable">
            <Trophy className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{t("soloQuiz")}</span>
            <span className="block text-sm text-muted-foreground">{t("level", { n: quizLevel })}</span>
          </span>
          <ChevronLeft aria-hidden className="size-5 shrink-0 text-muted-foreground ltr:rotate-180" />
        </SurfaceCard>
      </Link>
    ),
    w: homeSections.length > 0 && (
      <nav aria-label={t("sectionsNav")} className="min-w-0">
        <div className={homeSections.length <= RING_ROOM ? "home-wheel" : "home-grid"}>
          {homeSections.length <= RING_ROOM && <div className="home-wheel-centre hidden xl:block">{emblem("size-52")}</div>}
          <ul style={{ "--n": homeSections.length } as CSSProperties}>
            {homeSections.map(({ key, href, icon: Icon }, i) => (
              <li key={key} style={{ "--i": i } as CSSProperties}>
                <Link
                  href={href}
                  className="flex size-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-card p-2 text-center text-card-foreground shadow-sm transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:rounded-full xl:gap-1 xl:p-1.5"
                >
                  <span className="nav-icon">
                    <Icon aria-hidden className="size-6 shrink-0 xl:size-5" />
                  </span>
                  <span className="text-xs font-bold leading-tight sm:text-sm xl:text-[0.6875rem]">{t(`sections.${key}`)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    ),
    r: <ReviewsShowcase />,
    x: (
      <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label={t("cell")}>
        <QuietCorner />
        <ServantOnboardingTour />
      </div>
    ),
  };

  return (
    <div data-page-main className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-3 pb-6 pt-2 sm:px-4">
      <div className="flex min-h-11 items-center justify-between gap-2">
        {/* The space is reserved until the session is known, so the page does not jump. */}
        <div className="min-w-0">
          {authKnown &&
            (user ? (
              <UserGreeting user={user} />
            ) : (
              <Link
                href="/auth/signin"
                className="flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold text-card-foreground shadow-xs hover:bg-muted"
              >
                <LogIn aria-hidden className="size-4 shrink-0 text-primary-readable" /> {t("signInGoogle")}
              </Link>
            ))}
        </div>
        <SiteMenu className="border border-border bg-card" />
      </div>

      <header data-testid="home-hero" className="flex flex-col items-center gap-3 text-center">
        {emblem("size-28 sm:size-32 xl:hidden")}
        <div className="flex items-center justify-center gap-4">
          {eagle("")}
          <h1 className="font-heading text-3xl font-bold leading-tight text-foreground sm:text-4xl">{tCommon("appName")}</h1>
          {eagle("-scale-x-100")}
        </div>
        <div className="flex min-h-9 max-w-full items-center">
          <LiturgicalSeasonBadge />
        </div>
      </header>

      {isUsualHome(home) ? (
        <>
          <div className="grid items-center gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_33rem_minmax(0,1fr)]">
            {blocks.h}
            <div className="grid min-w-0 content-start gap-4 self-stretch xl:order-3 xl:self-center">
              {blocks.v}
              {blocks.c}
              {blocks.z}
            </div>
            <div className="min-w-0 md:col-span-2 xl:order-2 xl:col-span-1">{blocks.w}</div>
          </div>
          {blocks.r}
          {blocks.x}
        </>
      ) : (
        // The reader's own order (/customize): one column on phones, two on wider screens.
        <div data-testid="home-own" className="grid items-start gap-4 md:grid-cols-2">
          {[...home.shown].map((code) => {
            const block = code as HomeBlock;
            const wide = "wrx".includes(block);
            return (
              <div key={block} data-block={block} className={wide ? "min-w-0 empty:hidden md:col-span-2" : "min-w-0 empty:hidden"}>
                {home.folded.includes(block) ? <FoldedBlock title={t(`blocks.${HOME_BLOCKS[block]}`)}>{blocks[block]}</FoldedBlock> : blocks[block]}
              </div>
            );
          })}
        </div>
      )}

      <footer className="pt-2 text-center text-sm text-muted-foreground print:hidden">
        <ul className="flex flex-wrap items-center justify-center gap-x-4">
          <li>
            <Link href={SETTINGS_SECTION.href} className="inline-flex min-h-9 items-center underline-offset-4 hover:text-foreground hover:underline">
              {t("sections.settings")}
            </Link>
          </li>
          <li>
            <Link href="/customize" className="inline-flex min-h-9 items-center underline-offset-4 hover:text-foreground hover:underline">
              {tShell("customize")}
            </Link>
          </li>
          {INFO_LINKS.map((l) => (
            <li key={l.key}>
              <Link href={l.href} className="inline-flex min-h-9 items-center underline-offset-4 hover:text-foreground hover:underline">
                {tShell(l.key)}
              </Link>
            </li>
          ))}
        </ul>
      </footer>
    </div>
  );
}

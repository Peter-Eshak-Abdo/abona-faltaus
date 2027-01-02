"use client";
import ArLabel from "@/components/ArLabel";
import { labelFor } from "@/lib/labels";
import { useLocale, useTranslations } from "next-intl";

import { Fragment, use, useEffect, useEffectEvent, useMemo, useState } from "react";
import { FaBookOpen, FaChevronLeft, FaChevronRight, FaListUl, FaUserCheck } from "react-icons/fa";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { resolveLinks, sectionsOf, type DeckSection } from "@/lib/liturgies/books";
import { loadDeck } from "./data";
import FlipMode from "./FlipMode";
import { LinkedItems, type LinkContext } from "./Linked";
import Section, { sectionAnchor, sectionLabel } from "./Section";

interface Props extends LinkContext {
  deckId: string;
  title: string;
  subtitle?: string;
  note?: string;
  /** Section to scroll to on mount (restored reading position). */
  initialSection: string | null;
  /** Full screen at once, on that section. */
  initialFlip?: boolean;
  onSection: (id: string) => void;
  nextPart?: { title: string; go: () => void; deckId: string };
  previousPart?: { title: string; go: () => void };
}

const smooth = (): ScrollBehavior =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

function scrollToSection(id: string) {
  document.getElementById(sectionAnchor(id))?.scrollIntoView({ behavior: smooth(), block: "start" });
}

export default function PartReader({ deckId, title, subtitle, note, initialSection, initialFlip = false, onSection, nextPart, previousPart, ...ctx }: Props) {
  const t = useTranslations("Reader");
  const locale = useLocale();
  const deck = use(loadDeck(deckId));
  const { day, book, catalog, prefs } = ctx;
  const links = useMemo(() => resolveLinks(deck, day, book, catalog), [deck, day, book, catalog]);
  const sections = useMemo(() => sectionsOf(deck, book.parts.find((p) => p.deckId === deckId && p.title === title)), [deck, book, deckId, title]);
  const [active, setActive] = useState<string | null>(initialSection ?? sections[0]?.id ?? null);
  const [tocOpen, setTocOpen] = useState(false);
  const [flipIndex, setFlipIndex] = useState<number | null>(() => (initialFlip ? Math.max(0, sections.findIndex((s) => s.id === initialSection)) : null));
  const activeIndex = Math.max(0, sections.findIndex((s) => s.id === active));

  const reportSection = useEffectEvent((id: string) => {
    setActive(id);
    onSection(id);
  });

  // The section crossing the reading line (a quarter down the screen) is the current one.
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        const id = hit?.target.getAttribute("data-section");
        if (id) reportSection(id);
      },
      { rootMargin: "-25% 0px -70% 0px" },
    );
    for (const s of sections) {
      const el = document.getElementById(sectionAnchor(s.id));
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [sections]);

  useEffect(() => {
    if (initialSection) document.getElementById(sectionAnchor(initialSection))?.scrollIntoView({ block: "start" });
  }, [initialSection]);

  // Warm the next part so turning to it is instant (and available offline once fetched).
  const nextDeckId = nextPart?.deckId;
  useEffect(() => {
    if (nextDeckId) loadDeck(nextDeckId).catch(() => undefined);
  }, [nextDeckId]);

  const myNext = useMemo(() => {
    if (!prefs.myRole) return null;
    for (let i = activeIndex + 1; i < sections.length; i++) if (sections[i].speaker === prefs.myRole) return sections[i];
    return null;
  }, [prefs.myRole, activeIndex, sections]);

  const go = (s: DeckSection | undefined) => {
    if (!s) return;
    setActive(s.id);
    scrollToSection(s.id);
  };

  const closeFlip = () => {
    const s = flipIndex === null ? undefined : sections[flipIndex];
    setFlipIndex(null);
    if (s) {
      setActive(s.id);
      onSection(s.id);
      requestAnimationFrame(() => document.getElementById(sectionAnchor(s.id))?.scrollIntoView({ block: "start" }));
    }
  };

  const toc = (
    <ol className="space-y-0.5">
      {sections.map((s, i) => (
        <li key={s.id}>
          <a
            href={`#${sectionAnchor(s.id)}`}
            data-role={s.speaker}
            aria-current={s.id === active ? "location" : undefined}
            onClick={(e) => {
              e.preventDefault();
              setTocOpen(false);
              go(s);
            }}
            className="flex min-h-10 items-start gap-2 rounded-md px-2 py-1.5 text-sm leading-snug hover:bg-muted aria-[current=location]:bg-muted aria-[current=location]:font-bold"
          >
            <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full bg-[var(--role)]" />
            <span className="min-w-0">
              {sectionLabel(s, deck.title) ? <ArLabel>{sectionLabel(s, deck.title)}</ArLabel> : `${t(`roles.${s.speaker}`)} (${i + 1})`}
              {s.speaker !== "all" && <span className="sr-only"> — {t(`roles.${s.speaker}`)}</span>}
            </span>
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="mx-auto max-w-[1320px] px-3 sm:px-4 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10">
      <aside aria-label={t("contentsOf", { title: labelFor(title, locale) })} className="hidden lg:block">
        <div className="sticky top-[calc(var(--lr-bar)+1rem)] max-h-[calc(100dvh-var(--lr-bar)-7rem)] overflow-y-auto pb-6 pe-1">
          <p className="mb-2 px-2 text-sm font-bold text-muted-foreground">{t("partContents")}</p>
          {toc}
        </div>
      </aside>

      <div data-page-main id="lr-main" className="min-w-0 pb-36 lg:pb-28">
        <header className="mb-4 border-b border-border pb-3">
          <h2 className="font-naskh text-2xl font-bold text-primary sm:text-3xl"><ArLabel>{title}</ArLabel></h2>
          {subtitle && <p className="mt-1 text-muted-foreground"><ArLabel>{subtitle}</ArLabel></p>}
          {note && <p className="mt-1 text-sm text-muted-foreground"><ArLabel>{note}</ArLabel></p>}
        </header>

        {sections.map((s) => (
          <Fragment key={s.id}>
            <Section section={s} prefs={prefs} anchored repeatedTitle={deck.title} slide="book" />
            <LinkedItems links={links.get(s.id)} ctx={ctx} depth={0} />
          </Fragment>
        ))}
        <LinkedItems links={links.get("")} ctx={ctx} depth={0} />

        <nav aria-label={t("neighbours")} className="mt-8 grid gap-3 sm:grid-cols-2">
          {previousPart ? (
            <button type="button" onClick={previousPart.go} className="flex min-h-14 items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-start hover:bg-muted">
              <FaChevronRight aria-hidden className="shrink-0 ltr:rotate-180 text-muted-foreground" />
              <span>
                <span className="block text-xs text-muted-foreground">{t("previousPart")}</span>
                <span className="font-bold"><ArLabel>{previousPart.title}</ArLabel></span>
              </span>
            </button>
          ) : (
            <span />
          )}
          {nextPart && (
            <button type="button" onClick={nextPart.go} className="flex min-h-14 items-center gap-3 rounded-lg bg-primary px-4 py-3 text-start text-primary-foreground hover:opacity-90 sm:col-start-2">
              <span className="flex-1">
                <span className="block text-xs opacity-80">{t("nextPart")}</span>
                <span className="font-bold"><ArLabel>{nextPart.title}</ArLabel></span>
              </span>
              <FaChevronLeft aria-hidden className="shrink-0 ltr:rotate-180" />
            </button>
          )}
        </nav>
      </div>

      <nav
        data-bottom-bar
        aria-label={t("navigate")}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:inset-x-auto lg:bottom-5 lg:left-1/2 lg:-translate-x-1/2 lg:rounded-full lg:border lg:px-3 lg:shadow-lg"
      >
        <div className="mx-auto flex max-w-xl items-stretch justify-around gap-1 px-1 lg:gap-2">
          <BarButton label={t("contents")} onClick={() => setTocOpen(true)} className="lg:hidden" icon={<FaListUl aria-hidden />} />
          <BarButton label={t("previous")} onClick={() => go(sections[activeIndex - 1])} disabled={activeIndex === 0} icon={<FaChevronRight aria-hidden className="ltr:rotate-180" />} />
          <BarButton label={t("next")} onClick={() => go(sections[activeIndex + 1])} disabled={activeIndex >= sections.length - 1} icon={<FaChevronLeft aria-hidden className="ltr:rotate-180" />} />
          {prefs.myRole && (
            <BarButton
              label={t("myPart", { role: t(`roles.${prefs.myRole}`) })}
              onClick={() => go(myNext ?? undefined)}
              disabled={!myNext}
              icon={<FaUserCheck aria-hidden />}
              title={t(myNext ? "myPartNext" : "myPartNone", { role: t(`roles.${prefs.myRole}`) })}
            />
          )}
          <BarButton label={t("flip")} onClick={() => setFlipIndex(activeIndex)} icon={<FaBookOpen aria-hidden />} title={t("flipHint")} />
        </div>
      </nav>

      <Sheet open={tocOpen} onOpenChange={setTocOpen}>
        <SheetContent side="right" className="w-[88vw] max-w-sm overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-naskh"><ArLabel>{title}</ArLabel></SheetTitle>
            <SheetDescription>{t("pickPart")}</SheetDescription>
          </SheetHeader>
          <div className="px-2 pb-6">{toc}</div>
        </SheetContent>
      </Sheet>

      {flipIndex !== null && (
        <FlipMode title={title} repeatedTitle={deck.title} sections={sections} index={flipIndex} onIndex={setFlipIndex} onClose={closeFlip} prefs={prefs} />
      )}
    </div>
  );
}

function BarButton({ label, icon, onClick, disabled, className = "", title }: { label: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean; className?: string; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex min-h-14 min-w-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-2 text-xs font-bold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40 lg:min-h-12 lg:flex-none lg:flex-row lg:gap-2 lg:rounded-full lg:px-4 lg:text-sm ${className}`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

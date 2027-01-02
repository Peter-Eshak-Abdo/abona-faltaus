"use client";
import ReadingComfortToolbar from "@/components/a11y/ReadingComfortToolbar";
import SiteMenu from "@/components/shell/SiteMenu";
import ArLabel from "@/components/ArLabel";
import { useLocale, useTranslations } from "next-intl";
import { isRtlLocale } from "@/i18n/routing";

import { use, useEffect, useMemo, useState } from "react";
import { FaBookOpen, FaFont, FaMinus, FaPlus } from "react-icons/fa";
import BackButton from "@/components/navigation/BackButton";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Link } from "@/i18n/navigation";
import { getLiturgicalDay, type LiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { composeMassBook, composeTasbehaBook, kindOf, type Catalog, type DeckMeta } from "@/lib/liturgies/books";
import { useIsClient, useStoredState } from "@/lib/use-stored-state";
import { loadCatalog } from "./data";
import { Skeleton } from "./Linked";
import LoadBoundary from "./LoadBoundary";
import OfflineSave from "./OfflineSave";
import PartReader from "./PartReader";
import { egyptToday } from "@/lib/egypt-date";
import {
  DEFAULT_PREFS,
  PICKABLE_ROLES,
  positionKey,
  PREFS_KEY,
  SCALES,
  type ReaderPosition,
  type ReaderPrefs,
} from "./prefs";

export type BookKind = "mass" | "tasbeha";

const BOOK_HREF: Record<BookKind, string> = { mass: "/liturgies", tasbeha: "/tasbeha" };

const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

function initialDate(): Date {
  const param = new URLSearchParams(window.location.search).get("date");
  return param && /^\d{4}-\d{2}-\d{2}$/.test(param) && !Number.isNaN(dateOf(param).getTime()) ? dateOf(param) : egyptToday();
}

/**
 * The Mass or Tasbeha book for one day, composed from the St. Mary Elnozha decks according to the Coptic
 * calendar (season, feast, fast, tune, Sunday/weekday readings, Adam/Watos), with the day's Katameros readings
 * in place. Rendering waits for the client: "today" is the reader's local date.
 */
export default function LiturgyReader({ kind }: { kind: BookKind }) {
  const t = useTranslations("Reader");
  const isClient = useIsClient();
  const locale = useLocale();
  return (
    <div dir={isRtlLocale(locale) ? "rtl" : "ltr"} lang={locale === "cop" ? "en" : locale} className="lr-root min-h-app bg-background text-foreground [--lr-bar:3.5rem]">
      {isClient ? (
        <ReaderBody kind={kind} />
      ) : (
        <>
          <TopBar kind={kind} />
          <div className="mx-auto max-w-[1320px] px-4 py-6">
            <h1 className="font-naskh text-3xl font-bold text-primary">{t(`todayTitle.${kind}`)}</h1>
            <Skeleton lines={5} />
          </div>
        </>
      )}
    </div>
  );
}

function TopBar({ kind, actions }: { kind: BookKind; actions?: React.ReactNode }) {
  const t = useTranslations("Reader");
  return (
    <header data-page-header className="sticky top-0 z-40 h-[var(--lr-bar)] border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85 print:hidden">
      <div className="mx-auto flex h-full max-w-[1320px] items-center gap-1 px-2 sm:gap-2 sm:px-4">
        <BackButton title={t("back")} />
        <nav aria-label={t("book")} className="flex min-w-0 rounded-full bg-muted p-1">
          {(["mass", "tasbeha"] as const).map((k) => (
            <Link
              key={k}
              href={BOOK_HREF[k]}
              aria-current={k === kind ? "page" : undefined}
              className="grid min-h-9 place-items-center rounded-full px-1.5 text-sm min-[360px]:px-3 font-bold text-muted-foreground aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground sm:px-4"
            >
              {t(`books.${k}`)}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center sm:gap-1">
          {actions}
          <SiteMenu />
        </div>
      </div>
    </header>
  );
}

function ReaderBody({ kind }: { kind: BookKind }) {
  const t = useTranslations("Reader");
  const [date, setDate] = useState(initialDate);
  const day = useMemo(() => getLiturgicalDay(date), [date]);
  const [prefs, setPrefs] = useStoredState<ReaderPrefs>(PREFS_KEY, DEFAULT_PREFS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const todayIso = isoOf(new Date());

  const changeDate = (iso: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    const next = dateOf(iso);
    if (Number.isNaN(next.getTime())) return;
    setDate(next);
    const url = new URL(window.location.href);
    if (iso === todayIso) url.searchParams.delete("date");
    else url.searchParams.set("date", iso);
    window.history.replaceState(window.history.state, "", url);
  };

  return (
    <div style={{ ["--lr-scale" as string]: String(prefs.scale) }}>
      <TopBar
        kind={kind}
        actions={
          <>
            <button type="button" onClick={() => setLibraryOpen(true)} aria-label={t("allPrayers")} className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full text-sm font-bold hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-muted sm:px-4">
              <FaBookOpen aria-hidden /> <span className="hidden sm:inline">{t("allPrayers")}</span>
            </button>
            <button
              type="button"
              aria-label={t("displaySettings")}
              aria-expanded={settingsOpen}
              aria-controls="lr-settings"
              onClick={() => setSettingsOpen((o) => !o)}
              className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full text-sm font-bold hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-expanded:bg-muted sm:px-4"
            >
              <FaFont aria-hidden /> <span className="hidden sm:inline">{t("display")}</span>
            </button>
          </>
        }
      />
      {settingsOpen && <SettingsPanel prefs={prefs} setPrefs={setPrefs} />}

      <DayHeader kind={kind} day={day} date={date} isToday={day.date === todayIso} onDate={changeDate} onToday={() => changeDate(todayIso)} />
      <RolePicker prefs={prefs} setPrefs={setPrefs} />

      <LoadBoundary what={t("todayBook")} fallback={<div className="mx-auto max-w-[1320px] px-4"><Skeleton lines={6} /></div>}>
        <BookView key={`${kind}:${day.date}`} kind={kind} day={day} prefs={prefs} libraryOpen={libraryOpen} setLibraryOpen={setLibraryOpen} />
      </LoadBoundary>
    </div>
  );
}

function DayHeader({ kind, day, date, isToday, onDate, onToday }: { kind: BookKind; day: LiturgicalDay; date: Date; isToday: boolean; onDate: (iso: string) => void; onToday: () => void }) {
  const t = useTranslations("Reader");
  const locale = useLocale();
  const civil = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
  const fast = day.isFastDay ? `${(locale === "ar" && day.fastNameAr) || t("fastDay")}${day.fishAllowed ? t("fishAllowed") : ""}` : t("noFast");
  return (
    <section aria-labelledby="lr-day" className="mx-auto max-w-[1320px] px-3 pb-2 pt-4 sm:px-4">
      <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-muted-foreground">
        <span>{isToday ? t("todayDate", { date: civil }) : civil}</span>
        <span>
          {day.coptic.day} {locale === "ar" ? day.coptic.monthNameAr : day.coptic.monthNameEn} {day.coptic.year} {t("anno")}{" "}
          <span lang="cop" dir="ltr" className="font-coptic">
            {day.coptic.monthNameCop}
          </span>
        </span>
      </p>
      <h1 id="lr-day" className="mt-2 font-naskh text-3xl font-bold leading-snug text-primary sm:text-4xl lg:text-5xl">
        {t(`dayTitle.${kind}`)} {locale === "ar" ? day.nameAr : day.nameEn}
      </h1>
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <div>
          <dt className="text-muted-foreground">{t("tune")}</dt>
          <dd className="font-bold">{t(`tunes.${day.tune}`)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t("fast")}</dt>
          <dd className="font-bold">{fast}</dd>
        </div>
        {kind === "mass" && (
          <>
            <div>
              <dt className="text-muted-foreground">{t("readings")}</dt>
              <dd className="font-bold">{day.readings === "sunday" ? t("sundayKatameros") : t("dailyKatameros")}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("agpeyaBefore")}</dt>
              <dd className="font-bold">{t(`hours.${day.agpeyaHours.length}`)}</dd>
            </div>
          </>
        )}
      </dl>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label htmlFor="lr-date" className="text-sm text-muted-foreground">
          {t("otherDay")}
        </label>
        <input
          id="lr-date"
          type="date"
          value={day.date}
          onChange={(e) => onDate(e.target.value)}
          className="min-h-11 rounded-xl border border-border bg-card px-3 text-base"
        />
        {!isToday && (
          <button type="button" onClick={onToday} className="min-h-11 rounded-xl px-3 text-sm font-bold text-primary underline-offset-4 hover:underline">
            {t("backToToday")}
          </button>
        )}
      </div>
    </section>
  );
}

function RolePicker({ prefs, setPrefs }: { prefs: ReaderPrefs; setPrefs: (p: (prev: ReaderPrefs) => ReaderPrefs) => void }) {
  const t = useTranslations("Reader");
  return (
    <div className="mx-auto max-w-[1320px] px-3 py-3 sm:px-4">
      <div role="group" aria-labelledby="lr-roles" className="flex flex-wrap items-center gap-2">
        <span id="lr-roles" className="text-sm text-muted-foreground">
          {t("roleColours")}
        </span>
        {PICKABLE_ROLES.map((r) => (
          <button
            key={r}
            type="button"
            data-role={r}
            aria-pressed={prefs.myRole === r}
            onClick={() => setPrefs((p) => ({ ...p, myRole: p.myRole === r ? null : r }))}
            className="min-h-11 rounded-xl border-s-4 border-[var(--role)] bg-[var(--role-bg)] px-4 text-sm font-bold text-[color:var(--role)] outline-offset-2 ring-[var(--role)] hover:ring-1 focus-visible:outline-2 focus-visible:outline-ring aria-pressed:ring-2"
          >
            {t(`roles.${r}`)}
            {prefs.myRole === r && <span className="ms-1 font-normal">{t("myRole")}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function SettingsPanel({ prefs, setPrefs }: { prefs: ReaderPrefs; setPrefs: (p: (prev: ReaderPrefs) => ReaderPrefs) => void }) {
  const t = useTranslations("Reader");
  const tA = useTranslations("A11y");
  const langs = [
    { key: "coptic", label: t("coptic") },
    { key: "translit", label: t("translit") },
    { key: "arabic", label: t("arabic") },
  ] as const;
  const shown = langs.filter((l) => prefs[l.key]).length;
  const scaleIndex = Math.max(0, SCALES.indexOf(prefs.scale));
  return (
    <div id="lr-settings" className="mx-auto mt-2 max-w-[1320px] px-3 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-2xl border border-border bg-card px-4 py-3">
        <div role="group" aria-labelledby="lr-langs" className="flex flex-wrap items-center gap-2">
          <span id="lr-langs" className="text-sm text-muted-foreground">
            {t("shownTexts")}
          </span>
          {langs.map((l) => (
            <button
              key={l.key}
              type="button"
              aria-pressed={prefs[l.key]}
              disabled={prefs[l.key] && shown === 1}
              title={prefs[l.key] && shown === 1 ? t("keepOne") : undefined}
              onClick={() => setPrefs((p) => ({ ...p, [l.key]: !p[l.key] }))}
              className="min-h-11 rounded-full border border-border px-4 text-sm font-bold aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground disabled:cursor-not-allowed"
            >
              {l.label}
            </button>
          ))}
        </div>
        <div role="group" aria-labelledby="lr-size" className="flex items-center gap-2">
          <span id="lr-size" className="text-sm text-muted-foreground">
            {t("fontSize")}
          </span>
          <button
            type="button"
            aria-label={t("smaller")}
            disabled={scaleIndex === 0}
            onClick={() => setPrefs((p) => ({ ...p, scale: SCALES[Math.max(0, SCALES.indexOf(p.scale) - 1)] ?? 1 }))}
            className="grid size-11 place-items-center rounded-full border border-border disabled:opacity-40"
          >
            <FaMinus aria-hidden />
          </button>
          <output className="w-12 text-center text-sm tabular-nums" aria-live="polite">
            {Math.round(prefs.scale * 100)}%
          </output>
          <button
            type="button"
            aria-label={t("larger")}
            disabled={scaleIndex === SCALES.length - 1}
            onClick={() => setPrefs((p) => ({ ...p, scale: SCALES[Math.min(SCALES.length - 1, SCALES.indexOf(p.scale) + 1)] ?? 1 }))}
            className="grid size-11 place-items-center rounded-full border border-border disabled:opacity-40"
          >
            <FaPlus aria-hidden />
          </button>
        </div>
        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          {tA("readingTools")} <ReadingComfortToolbar />
        </div>
      </div>
    </div>
  );
}

/** The slide a hymn was opened from (see HymnLink): the reader comes back to it. */
function slideInAddress(): { section: string; deck: string; flip: boolean } | null {
  const query = new URLSearchParams(window.location.search);
  const section = query.get("slide");
  return section && /^[\w-]{1,80}$/.test(section) ? { section, deck: section.replace(/-\d+$/, ""), flip: query.get("flip") === "1" } : null;
}

function BookView({ kind, day, prefs, libraryOpen, setLibraryOpen }: { kind: BookKind; day: LiturgicalDay; prefs: ReaderPrefs; libraryOpen: boolean; setLibraryOpen: (open: boolean) => void }) {
  const t = useTranslations("Reader");
  const catalog = use(loadCatalog());
  const book = useMemo(() => (kind === "mass" ? composeMassBook(day, catalog) : composeTasbehaBook(day, catalog)), [kind, day, catalog]);
  const [position, setPosition] = useStoredState<ReaderPosition | null>(positionKey(kind), null);
  const [slide] = useState(slideInAddress);
  const slidePart = slide ? book.parts.findIndex((p) => p.deckId === slide.deck) : -1;
  const [restored] = useState(() =>
    slide && slidePart >= 0 ? { part: slidePart, section: slide.section } : position && position.date === day.date && position.part < book.parts.length ? position : null,
  );
  // Used once: a reload later must not jump back to it.
  useEffect(() => {
    if (!slide) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("slide");
    url.searchParams.delete("flip");
    window.history.replaceState(window.history.state, "", url);
  }, [slide]);
  const [partIndex, setPartIndex] = useState(restored?.part ?? 0);
  const [libraryDeck, setLibraryDeck] = useState<DeckMeta | null>(() => (slide && slidePart < 0 ? (catalog.decks.find((d) => d.id === slide.deck) ?? null) : null));

  const goToPart = (i: number) => {
    setLibraryDeck(null);
    setPartIndex(i);
    setPosition({ date: day.date, part: i, section: null });
    document.getElementById("lr-parts")?.scrollIntoView({ block: "start" });
  };

  if (!book.parts.length) {
    return <p className="mx-auto max-w-[1320px] px-4 py-6">{t(kind === "tasbeha" && day.occasion === "pascha" ? "noPraiseInPascha" : "noneForDay")}</p>;
  }

  const part = book.parts[partIndex] ?? book.parts[0];
  const ctx = { day, book, catalog, prefs };

  return (
    <>
      <div className="mx-auto max-w-[1320px] px-3 pb-3 sm:px-4">
        <OfflineSave day={day} catalog={catalog} />
      </div>
      <nav id="lr-parts" aria-label={t("orderOf", { book: t(`books.${kind}`) })} className="mx-auto max-w-[1320px] scroll-mt-[var(--lr-bar)] px-3 pb-4 sm:px-4">
        <ol className="flex snap-x gap-2 overflow-x-auto pb-2 lg:flex-wrap lg:overflow-visible">
          {book.parts.map((p, i) => (
            <li key={`${p.deckId}-${i}`} className="snap-start">
              <button
                type="button"
                aria-current={!libraryDeck && i === partIndex ? "step" : undefined}
                onClick={() => goToPart(i)}
                className="flex min-h-14 w-max max-w-[16rem] items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2 text-start hover:bg-muted aria-[current=step]:border-primary aria-[current=step]:bg-primary aria-[current=step]:text-primary-foreground"
              >
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full border border-current text-xs font-bold tabular-nums">
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold"><ArLabel>{p.title}</ArLabel></span>
                  {p.note && <span className="block truncate text-xs opacity-80"><ArLabel>{p.note}</ArLabel></span>}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {libraryDeck ? (
        <>
          <div className="mx-auto mb-3 flex max-w-[1320px] flex-wrap items-center gap-3 px-3 sm:px-4">
            <p className="text-sm text-muted-foreground">{t("fromLibrary")}</p>
            <button type="button" onClick={() => goToPart(partIndex)} className="min-h-11 rounded-xl px-3 text-sm font-bold text-primary hover:underline">
              {t("backToOrder")}
            </button>
          </div>
          <LoadBoundary key={libraryDeck.id} what={t("thisPrayer")} fallback={<div className="mx-auto max-w-[1320px] px-4"><Skeleton lines={6} /></div>}>
            <PartReader key={libraryDeck.id} deckId={libraryDeck.id} title={libraryDeck.title} subtitle={libraryDeck.folder} initialSection={slide?.deck === libraryDeck.id ? slide.section : null} initialFlip={slide?.deck === libraryDeck.id && slide.flip} onSection={() => undefined} {...ctx} />
          </LoadBoundary>
        </>
      ) : (
        <LoadBoundary key={part.deckId} what={t("thisPart")} fallback={<div className="mx-auto max-w-[1320px] px-4"><Skeleton lines={6} /></div>}>
          <PartReader
            key={part.deckId}
            deckId={part.deckId}
            title={part.title}
            subtitle={part.deckTitle}
            note={part.note}
            initialSection={restored && restored.part === partIndex ? restored.section : null}
            initialFlip={Boolean(slide?.flip) && slide?.deck === part.deckId}
            onSection={(id) => setPosition({ date: day.date, part: partIndex, section: id })}
            nextPart={partIndex < book.parts.length - 1 ? { title: book.parts[partIndex + 1].title, deckId: book.parts[partIndex + 1].deckId, go: () => goToPart(partIndex + 1) } : undefined}
            previousPart={partIndex > 0 ? { title: book.parts[partIndex - 1].title, go: () => goToPart(partIndex - 1) } : undefined}
            {...ctx}
          />
        </LoadBoundary>
      )}

      <Library
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        catalog={catalog}
        onPick={(d) => {
          setLibraryDeck(d);
          setLibraryOpen(false);
          requestAnimationFrame(() => document.getElementById("lr-parts")?.scrollIntoView({ block: "start" }));
        }}
      />
    </>
  );
}

function Library({ open, onOpenChange, catalog, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; catalog: Catalog; onPick: (d: DeckMeta) => void }) {
  const t = useTranslations("Reader");
  const [query, setQuery] = useState("");
  const groups = useMemo(() => {
    const q = query.trim();
    const map = new Map<string, DeckMeta[]>();
    for (const d of catalog.decks) {
      if (kindOf(d) === "readings" || !d.verses) continue;
      if (q && !d.path.includes(q)) continue;
      const top = d.folder.split("/")[0] === "." ? t("other") : d.folder.split("/")[0].replace(/^\d+\s+/, "");
      map.set(top, [...(map.get(top) ?? []), d]);
    }
    return [...map.entries()];
  }, [catalog, query, t]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[92vw] max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="font-naskh">{t("allPrayers")}</SheetTitle>
          <SheetDescription>{t("libraryDesc")}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          <label htmlFor="lr-lib-q" className="sr-only">
            {t("searchPrayers")}
          </label>
          <input
            id="lr-lib-q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchHint")}
            className="mb-3 min-h-11 w-full rounded-xl border border-border bg-card px-3"
          />
          {groups.length === 0 && <p className="text-sm text-muted-foreground">{t("noMatch")}</p>}
          {groups.map(([group, decks]) => (
            <details key={group} open={Boolean(query.trim())} className="border-b border-border py-1">
              <summary className="flex min-h-11 cursor-pointer items-center font-bold">
                <ArLabel>{group}</ArLabel> <span className="ms-2 text-xs font-normal text-muted-foreground">({decks.length})</span>
              </summary>
              <ul className="pb-2">
                {decks.map((d) => (
                  <li key={d.id}>
                    <button type="button" onClick={() => onPick(d)} className="min-h-11 w-full rounded-xl px-3 py-2 text-start text-sm hover:bg-muted">
                      <ArLabel>{d.title}</ArLabel>
                      {d.folder.includes("/") && <span lang="ar" className="block text-xs text-muted-foreground">{d.folder.split("/").slice(1).join(" / ")}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}

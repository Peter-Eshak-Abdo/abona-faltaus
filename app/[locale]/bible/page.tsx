"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, ChevronLeft, ChevronRight, Headphones, Heart, CalendarDays, Search, SlidersHorizontal, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import ReadingComfortToolbar from "@/components/a11y/ReadingComfortToolbar";
import ArLabel from "@/components/ArLabel";
import TtsControls from "@/components/audio/TtsControls";
import BibleSearch from "@/components/bible/BibleSearch";
import ChapterPicker from "@/components/bible/ChapterPicker";
import ChapterText, { pairVerses } from "@/components/bible/ChapterText";
import LookPanel from "@/components/bible/LookPanel";
import DayModal from "@/components/bible/DayModal";
import VerseActions from "@/components/bible/VerseActions";
import VerseTranslationModal from "@/components/bible/VerseTranslationModal";
import StudioDialog from "@/components/studio/StudioDialog";
import type { CardText } from "@/lib/verse-card";
import CopticLoader from "@/components/loading/CopticLoader";
import PageSkeleton, { SectionSkeleton } from "@/components/loading/PageSkeleton";
import Ornament from "@/components/shell/Ornament";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { ErrorState } from "@/components/shell/States";
import { Link } from "@/i18n/navigation";
import { speak, stop as stopTts } from "@/lib/audio/tts-player";
import { useTts } from "@/lib/audio/use-tts";
import {
  BIBLE_LAYOUT_KEY,
  BIBLE_TEXTS,
  BIBLE_TEXTS_KEY,
  defaultTexts,
  loadReaderBooks,
  parseLayout,
  parseTexts,
  safePlace,
  stepChapter,
  toggleText,
  verseRanges,
  type BibleLayout,
  type Place,
  type ReaderBook,
} from "@/lib/bible-reader";
import { chapterHeadings, loadHeadings, type Headings } from "@/lib/bible-headings";
import { BIBLE_LOOK_KEY, DEFAULT_LOOK, HIGHLIGHTS_KEY, type HighlightColour, type Highlights, lookStyle, paint, parseLook, serializeLook, WIDTH_CLASS } from "@/lib/bible-look";
import { COPTIC_BOOK_NAMES } from "@/lib/bible-books-cop";
import { loadBibleBook, type BibleLang, type BookObj } from "@/lib/bible-utils";
import { bookNames, shortBookNames } from "@/lib/books";
import localforage from "@/lib/kv-store";
import { labelFor } from "@/lib/labels";
import { saveLastReading } from "@/lib/last-reading";
import { sendOrQueue } from "@/lib/offline/background-sync";
import { supabase } from "@/lib/supabase";
import { usePreferences } from "@/lib/use-preferences";
import { useOnlineStatus, useStoredState } from "@/lib/use-stored-state";

const LAST_READ_KEY = "bible_last_read";
type Favourite = { bIdx: number; cIdx: number; vNum: number };
type Loaded = Partial<Record<BibleLang, BookObj>>;
type Texts = { key: string; books: Loaded } | { key: string; failed: true };
const TEXT_LABEL = { ar: "scriptArabic", en: "scriptEnglish", cop: "scriptCoptic" } as const;
const list = { parse: parseTexts, serialize: (v: readonly BibleLang[]) => v.join(",") };

const copticName = new Map(Object.values(COPTIC_BOOK_NAMES).map((b) => [b.abbrev, b.coptic]));
const NO_HIGHLIGHTS: Highlights = {};
const lookStore = { parse: parseLook, serialize: serializeLook };
const raw = { serialize: (v: string) => v };
const ICON = "grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground";

export default function BibleReaderPage() {
  const t = useTranslations("Bible");
  const tx = useTranslations("BibleUi");
  const online = useOnlineStatus();
  const [books, setBooks] = useState<ReaderBook[] | null>(null);
  const [start, setStart] = useState<{ place: Place; favourites: Favourite[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // Older versions kept the whole Bible (16 MB) in IndexedDB; the service worker keeps the book files now.
    for (const k of ["offline_bible_data", "offline_coptic_bible_data", "offline_coptic_bible_data_v2"]) localforage.removeItem(k).catch(() => undefined);
    Promise.all([loadReaderBooks(), localforage.getItem<Favourite[]>("bible_favorites").catch(() => null)])
      .then(([list, favourites]) => {
        if (cancelled) return;
        if (!list.length) throw new Error("empty Bible index");
        let stored: string | null = null;
        try {
          stored = localStorage.getItem(LAST_READ_KEY);
        } catch {
          // storage blocked: start at Genesis
        }
        setStart({ place: safePlace(list, stored), favourites: favourites ?? [] });
        setBooks(list);
      })
      .catch((err) => {
        console.warn("Bible: could not load", err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (failed) {
    // Never a blank page: offline before the Bible was ever opened, or the data could not be loaded.
    return (
      <>
        <PageHeader title={t("title")} width="md" />
        <PageShell width="md">
          <ErrorState
            title={tx("theBibleCouldNotBeLoaded")}
            hint={online ? tx("loadingFailedPleaseTryAgain") : tx("youAreOfflineAndTheBible")}
            onRetry={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          />
        </PageShell>
      </>
    );
  }
  if (!books || !start) return <PageSkeleton variant="chapter" title={t("title")} />;
  return <Reader books={books} start={start.place} startFavourites={start.favourites} />;
}

function Reader({ books, start, startFavourites }: { books: ReaderBook[]; start: Place; startFavourites: Favourite[] }) {
  const t = useTranslations("Bible");
  const tx = useTranslations("BibleUi");
  const locale = useLocale();
  const [place, setPlace] = useState(start);
  const [chosen, setChosen] = useStoredState<readonly BibleLang[]>(BIBLE_TEXTS_KEY, defaultTexts(locale), list);
  const [layout, setLayout] = useStoredState<BibleLayout>(BIBLE_LAYOUT_KEY, "paragraph", { parse: parseLayout, ...raw });
  const { autoNext } = usePreferences();
  const [texts, setTexts] = useState<Texts | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [favourites, setFavourites] = useState(startFavourites);
  const [open, setOpen] = useState<"picker" | "search" | "meeting" | "translate" | "picture" | "look" | null>(null);
  const [look, setLook] = useStoredState(BIBLE_LOOK_KEY, DEFAULT_LOOK, lookStore);
  const [highlights, setHighlights] = useStoredState(HIGHLIGHTS_KEY, NO_HIGHLIGHTS);
  const [headings, setHeadings] = useState<{ ar?: Headings; en?: Headings }>({});
  const pendingVerse = useRef<number | null>(null);
  const tts = useTts();

  const book = books[place.book];
  // A text that does not have this book (some books did not survive in Coptic) is left out, with a note.
  const available = chosen.filter((text) => book[text]);
  const shown = available.length ? available : BIBLE_TEXTS.filter((text) => book[text]).slice(0, 1);
  const key = `${book.abbrev}:${shown.join(",")}`;

  useEffect(() => {
    let cancelled = false;
    const [abbrev, want] = key.split(":");
    Promise.all(parseTexts(want).map(async (text) => [text, await loadBibleBook(text, abbrev)] as const)).then(
      (loadedBooks) => {
        if (!cancelled) setTexts({ key, books: Object.fromEntries(loadedBooks) });
      },
      () => {
        if (!cancelled) setTexts({ key, failed: true });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, attempt]);

  const loaded = texts && texts.key === key ? texts : null;
  const ready = loaded && !("failed" in loaded) ? loaded.books : null;
  const chapter = place.chapter;
  const verses = useMemo(() => pairVerses({ ar: ready?.ar?.chapters[chapter], en: ready?.en?.chapters[chapter], cop: ready?.cop?.chapters[chapter] }), [ready, chapter]);

  // Titles in the languages on the page; a page of Coptic alone takes those of the site's language.
  const titleLangs = shown.filter((l) => l !== "cop");
  const wantTitles = look.headings ? (titleLangs.length ? titleLangs : [locale === "en" ? "en" : "ar"]).join(",") : "";
  useEffect(() => {
    let cancelled = false;
    for (const lang of wantTitles.split(",").filter((l): l is "ar" | "en" => l === "ar" || l === "en"))
      loadHeadings(lang).then(
        (all) => {
          if (!cancelled) setHeadings((h) => (h[lang] ? h : { ...h, [lang]: all }));
        },
        () => undefined, // the chapter is complete without its titles
      );
    return () => {
      cancelled = true;
    };
  }, [wantTitles]);
  const titles = Object.fromEntries((["ar", "en"] as const).filter((l) => wantTitles.includes(l) && headings[l]).map((l) => [l, chapterHeadings(headings[l] ?? null, book.abbrev, chapter)]));
  const colours = new Map(verses.flatMap((v) => {
    const colour = highlights[`${book.abbrev}:${chapter + 1}:${v.n}`];
    return colour ? [[v.n, colour] as const] : [];
  }));

  const name = labelFor(book.name, locale);
  const title = `${name} ${chapter + 1}`;
  const ttsKey = `bible:${book.abbrev}:${chapter}`;
  const listening = tts.key === ttsKey && tts.status !== "idle";

  useEffect(() => {
    try {
      localStorage.setItem(LAST_READ_KEY, JSON.stringify({ bIdx: place.book, cIdx: place.chapter }));
    } catch {
      // storage blocked: the place is kept for this visit only
    }
    saveLastReading({ href: "/bible", title: book.name, detail: String(place.chapter + 1) });
  }, [place, book.name]);

  // Leaving the page stops the reading.
  useEffect(() => () => stopTts(), []);

  // After a search result: the verse is there only once its chapter is.
  const showPending = useEffectEvent(() => {
    const el = pendingVerse.current === null ? null : document.getElementById(`verse-${pendingVerse.current}`);
    if (!el) return;
    pendingVerse.current = null;
    el.scrollIntoView({ block: "center" });
  });
  useEffect(() => {
    if (verses.length) showPending();
  }, [verses]);

  const goTo = (next: Place, verse: number | null = null) => {
    stopTts();
    pendingVerse.current = verse;
    setSelected(verse === null ? [] : [verse]);
    setPlace(next);
    setOpen(null);
    if (verse === null) window.scrollTo({ top: 0 });
  };

  /** The text that is read aloud: the first one on the page that has a voice. */
  const voiceOf = (b: Loaded): BibleLang => (b.ar ? "ar" : b.en ? "en" : "cop");
  const spoken = (b: ReaderBook, c: number, texts: Loaded, from = 0) => {
    const lang = voiceOf(texts);
    const verseList = texts[lang]?.chapters[c] ?? [];
    const intro = from ? "" : lang === "en" ? `${labelFor(b.name, "en")}, chapter ${c + 1}. ` : `${b.name}، ${locale === "ar" ? t("chapter") : ""} ${c + 1}. `;
    return intro + verseList.filter((v) => v.verse >= from).map((v) => (lang === "cop" ? v.text_coptic_arabic : v.text_vocalized || v.text_plain)).filter(Boolean).join(lang === "en" ? " " : ". ");
  };
  /** Reads a chapter; with "go on by itself" chosen in Settings, the next one follows. */
  const listen = (at: Place, texts: Loaded, from = 0) => {
    const b = books[at.book];
    const lang = voiceOf(texts);
    speak(spoken(b, at.chapter, texts, from), {
      key: `bible:${b.abbrev}:${at.chapter}`,
      lang: lang === "en" ? "en" : "ar",
      onEnd: autoNext
        ? () => {
            const next = stepChapter(books, at, 1);
            if (!next) return;
            const nb = books[next.book];
            const nextText = nb[lang] ? lang : "ar";
            loadBibleBook(nextText, nb.abbrev).then(
              (full) => {
                setSelected([]);
                setPlace(next);
                window.scrollTo({ top: 0 });
                listen(next, { [nextText]: full });
              },
              () => undefined, // offline and not saved: the reading simply ends here
            );
          }
        : undefined,
    });
  };

  const previous = stepChapter(books, place, -1);
  const next = stepChapter(books, place, 1);
  const label = (p: Place) => `${labelFor(books[p.book].name, locale)} ${p.chapter + 1}`;

  const isFavourite = (n: number) => favourites.some((f) => f.bIdx === place.book && f.cIdx === chapter && f.vNum === n);
  const favouriteHere = new Set(favourites.filter((f) => f.bIdx === place.book && f.cIdx === chapter).map((f) => f.vNum));
  const allFavourite = selected.length > 0 && selected.every(isFavourite);

  /** Adds the selected verses, or removes them when all are favourites already; kept on the device, then in the account. */
  const toggleFavourite = async () => {
    const mine = (f: Favourite) => f.bIdx === place.book && f.cIdx === chapter && selected.includes(f.vNum);
    const added = allFavourite ? [] : selected.filter((n) => !isFavourite(n));
    const list = allFavourite ? favourites.filter((f) => !mine(f)) : [...favourites, ...added.map((vNum) => ({ bIdx: place.book, cIdx: chapter, vNum }))];
    setFavourites(list);
    await localforage.setItem("bible_favorites", list).catch(() => undefined);
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const versesOf = (numbers: number[]) => numbers.map((verse) => ({ book: place.book, chapter, verse }));
    await sendOrQueue({ kind: "bookmark", url: "/api/account", body: { action: "favorites", add: versesOf(added), remove: added.length ? [] : versesOf(selected) } });
  };

  const between = selected.length > 1 ? verses.filter((v) => v.n > Math.min(...selected) && v.n < Math.max(...selected) && !selected.includes(v.n)).map((v) => v.n) : [];
  const toggleVerse = (n: number, range?: boolean) =>
    setSelected((s) => {
      const last = s[s.length - 1];
      if (range && last !== undefined) return [...new Set([...s, ...verses.map((v) => v.n).filter((v) => v >= Math.min(last, n) && v <= Math.max(last, n))])];
      return s.includes(n) ? s.filter((v) => v !== n) : [...s, n];
    });
  const highlight = (colour: HighlightColour | null) => {
    setHighlights((all) => paint(all, book.abbrev, chapter, selected, colour));
    setSelected([]);
  };

  const bookShort = locale === "ar" || !book.ar ? shortBookNames[book.abbrev as keyof typeof shortBookNames] || book.name : name;
  const citation = `${bookShort} ${chapter + 1}:${locale === "ar" ? " " : ""}${verseRanges(selected, locale === "ar" ? "، " : ", ")}`;
  /** The chosen verses as a picture: each text apart, under its own name of the book. */
  const pictureTexts = (): CardText[] =>
    shown.flatMap((lang) => {
      const picked = verses.filter((v) => selected.includes(v.n) && v[lang]);
      if (!picked.length) return [];
      const digits = (n: number) => n.toLocaleString(lang === "ar" ? "ar-EG" : "en", { useGrouping: false });
      const text = picked.map((v) => `${picked.length > 1 ? `${digits(v.n)} ` : ""}${v[lang]!.text_vocalized || v[lang]!.text_plain}`).join(" ");
      const names = { ar: bookNames[book.abbrev as keyof typeof bookNames] ?? book.name, en: book.nameEn, cop: book.nameCop };
      const numbers = `${chapter + 1}:${verseRanges(selected, lang === "ar" ? "، " : ", ")}`;
      return [{ lang, text, ref: `${names[lang] ?? bookShort} ${lang === "ar" ? numbers.replace(/\d/g, (d) => digits(Number(d))) : numbers}` }];
    });
  const selectedText = verses
    .filter((v) => selected.includes(v.n))
    .map((v) => `(${v.n}) ${BIBLE_TEXTS.map((text) => v[text]).filter((x) => x !== undefined).map((x) => x.text_vocalized || x.text_plain).join("\n")}`)
    .join(" ");
  const selectedBook = ready ? (ready.ar ?? ready.en ?? ready.cop) : null;

  // The Arabic Bible is read from right to left: dragging the page to the right turns to the next chapter.
  const touch = useRef({ x: 0, y: 0 });
  const onTouchEnd = (e: React.TouchEvent) => {
    const dx = e.changedTouches[0].clientX - touch.current.x;
    const dy = Math.abs(e.changedTouches[0].clientY - touch.current.y);
    const fromEdge = touch.current.x < 24 || touch.current.x > window.innerWidth - 24; // the system's own back gesture
    if (fromEdge || Math.abs(dx) < 80 || dy > 50) return;
    const to = dx > 0 === (shown[0] === "ar") ? next : previous;
    if (to) goTo(to);
  };

  return (
    <div data-bible-theme={look.theme === "site" ? undefined : look.theme} className={cn("bible-page", selected.length > 0 && "pb-40")}>
      <PageHeader
        title={
          <button
            type="button"
            onClick={() => setOpen("picker")}
            aria-label={`${title} — ${tx("chooseChapter")}`}
            className="flex min-h-11 max-w-full items-center gap-1 rounded-xl px-2 text-start hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span className="truncate">{title}</span>
            <ChevronDown aria-hidden className="size-4 shrink-0 text-primary-readable" />
          </button>
        }
        actions={
          <>
            <button type="button" onClick={() => setOpen("search")} title={t("searchBtn")} aria-label={t("searchBtn")} className={ICON}>
              <Search aria-hidden className="size-5" />
            </button>
            <button
              type="button"
              aria-pressed={listening}
              title={listening ? t("stop") : t("listen")}
              aria-label={listening ? t("stop") : t("listen")}
              disabled={!verses.length}
              onClick={() => (listening ? stopTts() : ready && listen(place, ready))}
              className={ICON}
            >
              {listening ? <Square aria-hidden className="size-4" /> : <Headphones aria-hidden className="size-5" />}
            </button>
            <button type="button" onClick={() => setOpen("look")} title={tx("look")} aria-label={tx("look")} className={ICON}>
              <SlidersHorizontal aria-hidden className="size-5" />
            </button>
          </>
        }
      >
        <div className="flex items-center justify-between gap-2">
          <div role="group" aria-label={tx("script")} className="scrollbar-none flex max-w-full gap-1 overflow-x-auto rounded-full bg-muted p-1">
            {BIBLE_TEXTS.map((text) => (
              <button
                key={text}
                type="button"
                data-text={text}
                aria-pressed={chosen.includes(text)}
                onClick={() => setChosen((now) => toggleText(now, text))}
                className="min-h-9 shrink-0 whitespace-nowrap rounded-full px-3 text-xs font-bold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground sm:text-sm"
              >
                {tx(TEXT_LABEL[text])}
              </button>
            ))}
          </div>
          <div className="flex">
            <ReadingComfortToolbar />
            <Link href="/bible/favorites" title={t("favoritesTitle")} aria-label={t("favoritesTitle")} className={ICON}>
              <Heart aria-hidden className="size-5" />
            </Link>
            <Link href="/bible/day" title={tx("meetingVerses")} aria-label={tx("meetingVerses")} className={ICON}>
              <CalendarDays aria-hidden className="size-5" />
            </Link>
          </div>
        </div>
        {listening && <TtsControls id={ttsKey} text={spoken(book, chapter, ready ?? {})} lang={ready && voiceOf(ready) === "en" ? "en" : "ar"} className="pt-2" />}
      </PageHeader>

      <PageShell width="md" className={WIDTH_CLASS[look.width]}>
        <div className="mb-6 space-y-3 text-center">
          <p className="font-heading text-3xl font-bold leading-snug sm:text-4xl">
            <ArLabel>{book.name}</ArLabel> {chapter + 1}
          </p>
          {shown.includes("cop") && copticName.get(book.abbrev) && (
            <p lang="cop" dir="ltr" className="font-coptic text-xl text-muted-foreground">
              {copticName.get(book.abbrev)}
            </p>
          )}
          <Ornament />
          {chosen.includes("cop") && !book.cop && <p className="text-sm text-muted-foreground">{tx("noCopticText")}</p>}
        </div>

        <article
          id="reading-canvas"
          data-place={`${book.name} ${chapter + 1}${selected.length ? `: ${verseRanges(selected, "، ")}` : ""}`}
          aria-label={tx("chapterText")}
          style={lookStyle(look)}
          onTouchStart={(e) => {
            touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchEnd={onTouchEnd}
        >
          {loaded && "failed" in loaded ? (
            <ErrorState
              className="text-base"
              hint={tx("thisBookCouldNotBeLoaded")}
              onRetry={() => {
                setTexts(null);
                setAttempt((n) => n + 1);
              }}
            />
          ) : !ready ? (
            <SectionSkeleton variant="chapter" label={tx("loadingTheBook")} />
          ) : verses.length ? (
            <ChapterText
              verses={verses}
              layout={layout}
              selected={new Set(selected)}
              favourites={favouriteHere}
              onToggle={toggleVerse}
              numbers={look.numbers}
              titles={titles}
              colours={colours}
            />
          ) : (
            <p className="py-10 text-center text-base text-muted-foreground">{tx("noVerses")}</p>
          )}
        </article>

        <nav aria-label={tx("chapters")} className={cn("mt-10 grid grid-cols-2 gap-3", !ready && "hidden")}>
          {previous ? (
            <button type="button" onClick={() => goTo(previous)} className="flex min-h-16 items-center gap-2 rounded-2xl border border-border bg-card p-3 text-start shadow-sm transition-colors hover:bg-muted">
              <ChevronRight aria-hidden className="size-5 shrink-0 text-primary-readable ltr:rotate-180" />
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">{tx("previousChapter")}</span>
                <span className="block font-bold leading-snug">{label(previous)}</span>
              </span>
            </button>
          ) : (
            <span />
          )}
          {next && (
            <button type="button" onClick={() => goTo(next)} className="flex min-h-16 items-center justify-end gap-2 rounded-2xl border border-border bg-card p-3 text-end shadow-sm transition-colors hover:bg-muted">
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">{tx("nextChapter")}</span>
                <span className="block font-bold leading-snug">{label(next)}</span>
              </span>
              <ChevronLeft aria-hidden className="size-5 shrink-0 text-primary-readable ltr:rotate-180" />
            </button>
          )}
        </nav>
      </PageShell>

      {selected.length > 0 && open === null && (
        <VerseActions
          citation={citation}
          text={selectedText}
          isFavourite={allFavourite}
          onClose={() => setSelected([])}
          onFavourite={() => void toggleFavourite()}
          onListen={() => ready && listen(place, ready, Math.min(...selected))}
          onMeeting={() => setOpen("meeting")}
          onTranslate={() => setOpen("translate")}
          onPicture={() => setOpen("picture")}
          onHighlight={highlight}
          onFill={between.length ? () => setSelected((now) => [...now, ...between]) : undefined}
        />
      )}

      {open === "look" && <LookPanel look={look} onChange={setLook} layout={layout} onLayout={setLayout} onClose={() => setOpen(null)} />}
      {open === "picker" && <ChapterPicker books={books} place={place} onPick={(p) => goTo(p)} onClose={() => setOpen(null)} />}
      {open === "search" && (
        <BibleSearch
          text={shown[0]}
          loading={<CopticLoader label={tx("preparingBibleSearch")} />}
          onClose={() => setOpen(null)}
          onGoTo={(abbrev, c, verse) => {
            const index = books.findIndex((b) => b.abbrev === abbrev);
            if (index >= 0) goTo({ book: index, chapter: c }, verse);
          }}
        />
      )}
      {open === "picture" && <StudioDialog fileName="verse" texts={pictureTexts()} onClose={() => setOpen(null)} />}
      {open === "translate" && <VerseTranslationModal book={book} chapter={chapter} verses={selected} citation={citation} onClose={() => setOpen(null)} />}
      {selectedBook && open === "meeting" && <DayModal book={selectedBook} chapter={chapter} selectedVerses={selected} setSelectedVerses={setSelected} onClose={() => setOpen(null)} />}
    </div>
  );
}

"use client";
import ArLabel from "@/components/ArLabel";
import { labelFor } from "@/lib/labels";
import { useLocale, useTranslations } from "next-intl";

import { Fragment, use, useId, useState } from "react";
import { FaChevronDown } from "react-icons/fa";
import type { LiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { resolveLinks, type Book, type Catalog, type ReadingSlot, type ResolvedLink } from "@/lib/liturgies/books";
import { htmlToPlainText } from "@/lib/strip-tags";
import { loadDeck, loadReadings } from "./data";
import LoadBoundary from "./LoadBoundary";
import type { ReaderPrefs } from "./prefs";
import Section from "./Section";

export interface LinkContext {
  day: LiturgicalDay;
  book: Book;
  catalog: Catalog;
  prefs: ReaderPrefs;
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div aria-hidden className="my-3 space-y-2 rounded-lg border-s-4 border-border px-4 py-3">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="h-4 animate-pulse rounded bg-muted motion-reduce:animate-none" style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  );
}

export function LinkedItems({ links, ctx, depth }: { links: ResolvedLink[] | undefined; ctx: LinkContext; depth: number }) {
  const t = useTranslations("Reader");
  if (!links?.length) return null;
  return (
    <>
      {links.map((link) =>
        link.type === "readings" ? (
          <LoadBoundary key={`r:${link.deckId}`} what={t("todayReadings")} offlineHint={t("readingsOffline")} fallback={<Skeleton lines={4} />}>
            <Readings day={ctx.day} slots={link.slots} label={link.label} showCoptic={ctx.prefs.coptic} />
          </LoadBoundary>
        ) : depth < 2 ? (
          <LinkedDeck key={`d:${link.deckId}`} link={link} ctx={ctx} depth={depth} />
        ) : null,
      )}
    </>
  );
}

function Readings({ day, slots, label, showCoptic }: { day: LiturgicalDay; slots: ReadingSlot[]; label: string; showCoptic: boolean }) {
  const t = useTranslations("Reader");
  const locale = useLocale();
  const data = use(loadReadings(day));
  const items = slots.flatMap((slot) => {
    if (slot === "synaxarium") {
      return (data.synaxarium ?? [])
        .filter((e) => e.titleAr || e.textAr)
        .map((e, i) => ({ key: `syn-${i}`, title: e.titleAr ? `${t("slots.synaxarium")}: ${e.titleAr}` : t("slots.synaxarium"), arabic: htmlToPlainText(e.textAr ?? ""), coptic: "", long: true }));
    }
    const arabic = data.readings?.[slot] ?? "";
    const coptic = data.coptic_readings?.[slot] ?? "";
    return arabic || coptic ? [{ key: slot, title: t(`slots.${slot}`), arabic, coptic, long: false }] : [];
  });

  return (
    <section data-role="reader" aria-label={t("readingsFor", { label: labelFor(label, locale) })} className="my-3 rounded-lg border-s-4 border-[var(--role)] bg-[var(--role-bg)] px-4 pb-4 pt-2 lg:px-6">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="lr-cue rounded-full bg-[var(--lr-paper)] px-3 py-0.5 text-sm font-bold text-[color:var(--role)] shadow-sm">{t("readerCue")}</span>
        <h3 className="font-naskh text-lg font-bold">{t("readingsTitle")}</h3>
      </div>
      {items.length === 0 && <p className="mt-2 text-sm text-muted-foreground">{t("noReading")}</p>}
      {items.map((item) =>
        item.long ? (
          <details key={item.key} className="group mt-3">
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold text-[color:var(--role)]">
              <FaChevronDown aria-hidden className="size-3 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              <ArLabel>{item.title}</ArLabel>
            </summary>
            <p lang="ar" dir="rtl" className="lr-ar mt-1 max-w-3xl whitespace-pre-line font-naskh">{item.arabic}</p>
          </details>
        ) : (
          <div key={item.key} className="mt-3">
            <h4 className="font-bold text-[color:var(--role)]"><ArLabel>{item.title}</ArLabel></h4>
            {item.arabic && <p lang="ar" dir="rtl" className="lr-ar mt-1 max-w-3xl font-naskh">{item.arabic}</p>}
            {showCoptic && item.coptic && (
              <p lang="cop" dir="ltr" className="lr-cop mt-2 max-w-3xl text-start font-coptic text-muted-foreground">
                {item.coptic}
              </p>
            )}
          </div>
        ),
      )}
    </section>
  );
}

function LinkedDeck({ link, ctx, depth }: { link: Extract<ResolvedLink, { type: "deck" }>; ctx: LinkContext; depth: number }) {
  const t = useTranslations("Reader");
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="my-3 rounded-lg border border-dashed border-border bg-card/60">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 w-full items-center gap-2 px-4 py-2 text-start font-bold text-primary focus-visible:outline-2 focus-visible:outline-ring"
      >
        <FaChevronDown aria-hidden className={`size-3 shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
        <span><ArLabel>{link.label}</ArLabel></span>
        <span className="ms-auto text-xs font-normal text-muted-foreground">{open ? t("hide") : t("showText")}</span>
      </button>
      <div id={panelId} hidden={!open} className="px-2 pb-2">
        {open && (
          <LoadBoundary what={link.label} fallback={<Skeleton />}>
            <NestedDeck id={link.deckId} ctx={ctx} depth={depth + 1} />
          </LoadBoundary>
        )}
      </div>
    </div>
  );
}

function NestedDeck({ id, ctx, depth }: { id: string; ctx: LinkContext; depth: number }) {
  const deck = use(loadDeck(id));
  const links = resolveLinks(deck, ctx.day, ctx.book, ctx.catalog);
  return (
    <>
      {deck.sections.map((s) => (
        <Fragment key={s.id}>
          <Section section={s} prefs={ctx.prefs} headingLevel="h4" repeatedTitle={deck.title} />
          <LinkedItems links={links.get(s.id)} ctx={ctx} depth={depth} />
        </Fragment>
      ))}
      <LinkedItems links={links.get("")} ctx={ctx} depth={depth} />
    </>
  );
}

"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell, pageWidth, type PageWidth } from "@/components/shell/PageShell";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const times = (n: number, render: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => render(i));
const CARD = "rounded-2xl border border-border bg-card p-4";

/** Lines of text: full width, the last one shorter. */
export function TextSkeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  return <div className={cn("space-y-3", className)}>{times(lines, (i) => <Skeleton key={i} className={cn("h-4", i === lines - 1 && "w-2/3")} />)}</div>;
}

/** Reading cards: a title and a few verses (Agpeya, Katameros, Synaxarium, articles). */
function Reader({ count = 3 }: { count?: number }) {
  return times(count, (i) => (
    <div key={i} className={cn(CARD, "space-y-4")}>
      <Skeleton className="h-6 w-1/3" />
      <TextSkeleton lines={4} />
    </div>
  ));
}

/** A Bible chapter: the ornate title, then verses. */
function Chapter() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <Skeleton className="mx-auto h-9 w-52" />
      {times(7, (i) => (
        <div key={i} className="flex gap-3">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <TextSkeleton lines={2} className="flex-1" />
        </div>
      ))}
    </div>
  );
}

/** Rows with an icon and two lines (hymns, lessons, files, settings). */
function List({ count = 7 }: { count?: number }) {
  return (
    <div className="space-y-2">
      {times(count, (i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
          <Skeleton className="size-11 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A grid of cards (quizzes, prayers, articles). */
function Cards({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {times(count, (i) => (
        <div key={i} className={cn(CARD, "space-y-3")}>
          <Skeleton className="h-5 w-2/3" />
          <TextSkeleton lines={2} />
          <Skeleton className="h-11 rounded-xl" />
        </div>
      ))}
    </div>
  );
}

/** Labelled fields and a button (forms, sign-in, profile). */
function Form({ count = 4 }: { count?: number }) {
  return (
    <div className={cn(CARD, "space-y-5")}>
      {times(count, (i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-11 rounded-xl" />
        </div>
      ))}
      <Skeleton className="h-11 w-32 rounded-xl" />
    </div>
  );
}

/** One question with its four answers. */
function Question() {
  return (
    <div className={cn(CARD, "space-y-5")}>
      <Skeleton className="h-2 rounded-full" />
      <Skeleton className="h-7 w-4/5" />
      <div className="grid gap-2 sm:grid-cols-2">{times(4, (i) => <Skeleton key={i} className="h-14 rounded-2xl" />)}</div>
    </div>
  );
}

/** A conversation and the message box under it. */
function Chat() {
  return (
    <div className="mx-auto flex min-h-[60dvh] w-full max-w-3xl flex-col gap-4">
      <Skeleton className="ms-auto h-12 w-2/5 rounded-2xl" />
      <div className="flex gap-3">
        <Skeleton className="size-9 shrink-0 rounded-full" />
        <TextSkeleton lines={4} className="flex-1" />
      </div>
      <Skeleton className="mt-auto h-14 rounded-3xl" />
    </div>
  );
}

/** A painted icon in its frame. */
export function IconFrameSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-2xl border-4 border-double border-primary/40 bg-card p-3", className)}>
      <Skeleton className="size-full min-h-40 rounded-xl" />
    </div>
  );
}

function Studio() {
  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
      <Form count={4} />
      <IconFrameSkeleton className="aspect-square w-full max-w-xl justify-self-center" />
    </div>
  );
}

/** Sections of text with a list of contents (privacy, terms, about, accessibility). */
function Article() {
  return (
    <div className="space-y-4">
      {times(4, (i) => (
        <div key={i} className={cn(CARD, "space-y-4")}>
          <Skeleton className="h-6 w-2/5" />
          <TextSkeleton lines={3} />
        </div>
      ))}
    </div>
  );
}

export const SKELETONS = { reader: Reader, chapter: Chapter, list: List, cards: Cards, form: Form, question: Question, chat: Chat, studio: Studio, article: Article } as const;
export type SkeletonVariant = keyof typeof SKELETONS;

/** The placeholder of one region; says "loading" once to a screen reader. */
export function SectionSkeleton({ variant, count, label, className }: { variant: SkeletonVariant; count?: number; label?: string; className?: string }) {
  const t = useTranslations("Loading");
  const Body = SKELETONS[variant];
  return (
    <div role="status" data-skeleton={variant} className={cn("space-y-3", className)}>
      <span className="sr-only">{label ?? t("label")}</span>
      <Body count={count} />
    </div>
  );
}

/**
 * A whole page while it loads: the real header when the title is known (nothing jumps when the page arrives),
 * a blank one of the same height in `loading.tsx`, and the skeleton of its body.
 */
export default function PageSkeleton({ variant, title, width = "lg", backHref, rows = false }: { variant: SkeletonVariant; title?: ReactNode; width?: PageWidth; backHref?: string; rows?: boolean }) {
  return (
    <>
      {title ? (
        <PageHeader title={title} width={width} backHref={backHref}>
          {rows && <Skeleton className="h-12 w-72 max-w-full rounded-full" />}
        </PageHeader>
      ) : (
        <div data-page-header aria-hidden className="sticky top-0 z-30 border-b border-border bg-background/95">
          <div className={cn("mx-auto px-2 sm:px-4", pageWidth(width))}>
            <div className="flex min-h-14 items-center gap-2">
              <Skeleton className="size-9 rounded-full" />
              <Skeleton className="h-5 w-40" />
              <Skeleton className="ms-auto size-9 rounded-full" />
            </div>
            {rows && <Skeleton className="mb-2 h-11 w-64 max-w-full rounded-full" />}
          </div>
        </div>
      )}
      <PageShell width={width}>
        <SectionSkeleton variant={variant} />
      </PageShell>
    </>
  );
}

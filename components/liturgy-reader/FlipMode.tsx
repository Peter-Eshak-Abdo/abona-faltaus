"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { FaChevronLeft, FaChevronRight, FaTimes } from "react-icons/fa";
import type { DeckSection } from "@/lib/liturgies/books";
import { ROLE_LABEL, type ReaderPrefs } from "./prefs";
import Section, { sectionLabel } from "./Section";

interface Props {
  title: string;
  repeatedTitle?: string;
  sections: DeckSection[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  prefs: ReaderPrefs;
}

/**
 * Full-screen, one section per page — for following along on a phone or projecting from a laptop.
 * Next: ← / PageDown / Space / swipe right (Arabic pages turn that way); previous: → / PageUp /
 * Shift+Space / swipe left; Home / End; Esc closes.
 */
export default function FlipMode({ title, repeatedTitle, sections, index, onIndex, onClose, prefs }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const last = sections.length - 1;
  const go = (i: number) => onIndex(Math.max(0, Math.min(last, i)));

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && /^(SELECT|INPUT|TEXTAREA)$/.test(target.tagName)) return;
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowLeft" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) go(index + 1);
    else if (e.key === "ArrowRight" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) go(index - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(last);
    else return;
    e.preventDefault();
  });

  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", handler);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const section = sections[index];
  if (!section) return null;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`وضع التقليب: ${title}`}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-background outline-none"
      onPointerDown={(e) => {
        pointer.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const start = pointer.current;
        pointer.current = null;
        if (!start) return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx > 0 ? index + 1 : index - 1);
      }}
    >
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق وضع التقليب"
          className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <FaTimes aria-hidden />
        </button>
        <p className="min-w-0 flex-1 truncate font-naskh font-bold">{title}</p>
        <label className="sr-only" htmlFor="lr-flip-jump">
          انتقل إلى جزء
        </label>
        <select
          id="lr-flip-jump"
          value={index}
          onChange={(e) => go(Number(e.target.value))}
          className="h-11 max-w-[45vw] rounded-md border border-border bg-card px-2 text-sm"
        >
          {sections.map((s, i) => (
            <option key={s.id} value={i}>
              {i + 1}. {sectionLabel(s, repeatedTitle) || ROLE_LABEL[s.speaker]}
            </option>
          ))}
        </select>
      </div>

      <div key={section.id} className="flex-1 overflow-y-auto px-3 py-4 motion-safe:animate-in motion-safe:fade-in sm:px-8" style={{ ["--lr-bar" as string]: "0rem" }}>
        <div className="mx-auto max-w-6xl" style={{ ["--lr-scale" as string]: String(prefs.scale * 1.2) }}>
          <Section section={section} prefs={prefs} repeatedTitle={repeatedTitle} />
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-border px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-muted font-bold disabled:opacity-40"
        >
          <FaChevronRight aria-hidden /> السابق
        </button>
        <p className="shrink-0 text-sm tabular-nums text-muted-foreground" aria-live="polite">
          {index + 1} / {sections.length}
        </p>
        <button
          type="button"
          onClick={() => go(index + 1)}
          disabled={index === last}
          className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-primary font-bold text-primary-foreground disabled:opacity-40"
        >
          التالي <FaChevronLeft aria-hidden />
        </button>
      </div>
    </div>
  );
}

"use client";

import { useRef, type KeyboardEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Star } from "lucide-react";
import { REVIEW_STARS } from "@/lib/reviews";
import { cn } from "@/lib/utils";

const ALL = Array.from({ length: REVIEW_STARS }, (_, i) => i + 1);

/** A mark out of five; halves and quarters are drawn by cutting the filled row. */
export function Stars({ value, className }: { value: number; className?: string }) {
  const t = useTranslations("Reviews");
  const locale = useLocale();
  const row = (filled: boolean) => ALL.map((n) => <Star key={n} aria-hidden className={cn("size-[1em] shrink-0", filled && "fill-current")} />);
  return (
    <span role="img" aria-label={t("outOfFive", { n: value.toLocaleString(locale) })} className={cn("relative inline-flex text-base text-primary-readable", className)}>
      <span className="flex opacity-40">{row(false)}</span>
      <span className="absolute inset-y-0 start-0 flex overflow-hidden" style={{ width: `${(Math.min(REVIEW_STARS, Math.max(0, value)) / REVIEW_STARS) * 100}%` }}>
        {row(true)}
      </span>
    </span>
  );
}

/** Choosing the mark: five radio buttons, with the arrow keys as well. */
export function StarInput({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const t = useTranslations("Reviews");
  const locale = useLocale();
  const group = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const step = { ArrowUp: 1, ArrowDown: -1, ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = Math.min(REVIEW_STARS, Math.max(1, value + step));
    onChange(next);
    group.current?.querySelectorAll<HTMLButtonElement>("button")[next - 1]?.focus();
  };
  return (
    <div ref={group} role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="flex w-fit">
      {ALL.map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={t("outOfFive", { n: n.toLocaleString(locale) })}
          tabIndex={value === n || (!value && n === 1) ? 0 : -1}
          onClick={() => onChange(n)}
          className="grid size-12 place-items-center rounded-full text-primary-readable transition-transform hover:bg-muted active:scale-90 motion-reduce:transition-none"
        >
          <Star aria-hidden className={cn("size-8", n <= value && "fill-current")} />
        </button>
      ))}
    </div>
  );
}

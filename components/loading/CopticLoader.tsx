"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useIsClient } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";

/** Arms of a Coptic cross: four equal arms, each ending in three points. */
const ARM = "M50 46 46 28 40 24 45 20 44 12 50 6 56 12 55 20 60 24 54 28Z";
const TURNS = [0, 90, 180, 270];
const PETALS = [0, 45, 90, 135, 180, 225, 270, 315];
const STARS = [
  [18, 30],
  [38, 16],
  [62, 24],
  [82, 42],
  [70, 68],
  [44, 80],
  [22, 60],
] as const;
const delay = (i: number, step = 0.18) => ({ animationDelay: `${(i * step).toFixed(2)}s` });

function Cross({ className }: { className?: string }) {
  return (
    <g className={className}>
      {TURNS.map((r) => (
        <path key={r} d={ARM} transform={`rotate(${r} 50 50)`} fill="currentColor" />
      ))}
      <circle cx="50" cy="50" r="5" fill="currentColor" />
    </g>
  );
}

/** Each drawing animates only `transform` and `opacity`, so it stays on the compositor. */
export const LOADER_VARIANTS = {
  /** A Coptic cross whose arms unfold one after the other, over a soft glow. */
  cross: (
    <>
      <circle className="cl-glow" cx="50" cy="50" r="40" fill="currentColor" opacity="0.12" />
      {TURNS.map((r, i) => (
        <g key={r} transform={`rotate(${r} 50 50)`}>
          <path className="cl-arm" style={delay(i)} d={ARM} fill="currentColor" />
        </g>
      ))}
      <circle cx="50" cy="50" r="5" fill="currentColor" />
    </>
  ),
  /** A halo: one golden arc turning around a still cross. */
  halo: (
    <>
      <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.2" />
      <path className="cl-spin" d="M50 8a42 42 0 0 1 42 42" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <g transform="translate(20 20) scale(0.6)">
        <Cross className="cl-glow" />
      </g>
    </>
  ),
  /** A parchment whose lines are written in a wave. */
  scroll: (
    <>
      <rect x="22" y="14" width="56" height="72" rx="5" fill="currentColor" opacity="0.12" />
      <rect x="16" y="10" width="68" height="9" rx="4.5" fill="currentColor" />
      <rect x="16" y="81" width="68" height="9" rx="4.5" fill="currentColor" />
      {[30, 42, 54, 66].map((y, i) => (
        <rect key={y} className="cl-line" style={delay(i, 0.22)} x="31" y={y - 2} width="38" height="4" rx="2" fill="currentColor" />
      ))}
    </>
  ),
  /** A stained-glass rose window: light goes round its eight panes. */
  glass: (
    <>
      {PETALS.map((r, i) => (
        <g key={r} transform={`rotate(${r} 50 50)`}>
          <path className="cl-pane" style={delay(i, 0.16)} d="M50 42 41 24a9 9 0 0 1 18 0Z" fill="currentColor" />
        </g>
      ))}
      <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="50" cy="50" r="6" fill="currentColor" />
    </>
  ),
  /** A constellation that twinkles while it drifts. */
  stars: (
    <g className="cl-drift">
      <path d={`M${STARS.map((s) => s.join(" ")).join("L")}Z`} fill="none" stroke="currentColor" strokeWidth="1" opacity="0.3" />
      {STARS.map(([x, y], i) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path className="cl-pane" style={delay(i, 0.24)} d="M0-8 2-2 8 0 2 2 0 8-2 2-8 0-2-2Z" fill="currentColor" />
        </g>
      ))}
    </g>
  ),
  /** A sanctuary lamp, swinging slowly on its chain. */
  lantern: (
    <g className="cl-swing">
      <path d="M50 4v20M36 36l14-14 14 14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M32 38h36l-5 34a13 13 0 0 1-26 0Z" fill="currentColor" opacity="0.18" />
      <path d="M32 38h36l-5 34a13 13 0 0 1-26 0Z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      <path className="cl-flame" d="M50 44c7 8 9 12 9 17a9 9 0 0 1-18 0c0-5 2-9 9-17Z" fill="currentColor" />
    </g>
  ),
} as const;

export type LoaderVariant = keyof typeof LOADER_VARIANTS;
const NAMES = Object.keys(LOADER_VARIANTS) as LoaderVariant[];
export const pickVariant = (random: number): LoaderVariant => NAMES[Math.min(NAMES.length - 1, Math.floor(random * NAMES.length))];

const PHRASES = 5;
const PHRASE_MS = 3200;

/**
 * The site's loading mark: one of six small drawings, chosen at random each time it appears. The server and the
 * first client render show the still cross, so the choice never breaks hydration. With reduced motion the drawing
 * stands still (see the global rule) and the phrase does not change.
 */
export default function CopticLoader({
  variant,
  label,
  progress,
  size = "md",
  phrases = true,
  fullScreen = false,
  className,
}: {
  variant?: LoaderVariant;
  /** What is being loaded; announced once. */
  label?: string;
  /** 0–100, when it is known. */
  progress?: number | null;
  size?: "sm" | "md";
  phrases?: boolean;
  fullScreen?: boolean;
  className?: string;
}) {
  const t = useTranslations("Loading");
  const isClient = useIsClient();
  const [picked] = useState(() => pickVariant(Math.random()));
  const [phrase, setPhrase] = useState(0);

  useEffect(() => {
    if (!phrases || window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced") return;
    const timer = setInterval(() => setPhrase((p) => (p + 1) % PHRASES), PHRASE_MS);
    return () => clearInterval(timer);
  }, [phrases]);

  const shown = variant ?? (isClient ? picked : null);
  const text = label ?? t("label");
  const known = typeof progress === "number";

  return (
    <div
      data-coptic-loader={shown ?? "still"}
      className={cn(
        "flex flex-col items-center justify-center gap-3 p-6 text-center",
        fullScreen ? "fixed inset-0 z-[60] bg-background/95" : "min-h-60 w-full",
        size === "sm" && "min-h-0 gap-2 p-3",
        className,
      )}
    >
      <svg aria-hidden viewBox="0 0 100 100" className={cn("text-primary-readable", size === "sm" ? "size-10" : "size-20")}>
        {shown ? LOADER_VARIANTS[shown] : <Cross />}
      </svg>
      <p role="status" className="font-bold text-foreground">
        {text}
      </p>
      {known && (
        <div role="progressbar" aria-label={text} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} className="h-2 w-56 max-w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
        </div>
      )}
      {/* One line is always reserved, so a longer phrase does not move what is under it. */}
      {phrases && size === "md" && (
        <p aria-hidden className="min-h-12 max-w-sm text-sm leading-relaxed text-muted-foreground">
          <span key={phrase} className="cl-phrase inline-block">
            {t(`phrases.${phrase + 1}`)}
          </span>
        </p>
      )}
    </div>
  );
}

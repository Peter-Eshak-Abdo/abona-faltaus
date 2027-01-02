"use client";

import { Loader2, Pause, Play, RotateCcw, RotateCw, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { SPEEDS, type HymnAudio } from "./useHymnAudio";

export const clock = (time: number) => {
  const s = Math.max(0, Math.floor(time || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Scrubber, play, five seconds back and forward, speed, and a part that repeats (from A to B). */
export default function PlayerBar({ player, seconds, className }: { player: HymnAudio; /** Known before the recording is. */ seconds: number; className?: string }) {
  const t = useTranslations("HymnPlayer");
  const { time, loop } = player;
  const total = player.duration || seconds;
  const part = (v: number) => `${(Math.min(v, total) / total) * 100}%`;
  const round = "grid size-11 shrink-0 place-items-center rounded-full text-foreground transition-colors hover:bg-muted";
  const mark = "grid h-11 min-w-11 place-items-center rounded-full border border-border px-2 text-sm font-bold aria-pressed:border-transparent aria-pressed:bg-accent aria-pressed:text-accent-foreground";
  return (
    // A player runs from left to right in every language.
    <div dir="ltr" className={cn("text-foreground", className)}>
      <div className="flex items-center gap-2 text-xs tabular-nums">
        <span className="w-10">{clock(time)}</span>
        <div className="relative h-11 flex-1">
          <div aria-hidden className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-muted-foreground/30">
            <div className="h-full bg-primary" style={{ width: part(time) }} />
          </div>
          {loop.a !== null && <div aria-hidden className="absolute top-1/2 h-4 -translate-y-1/2 rounded-sm border-x-2 border-accent bg-accent/40" style={{ left: part(loop.a), width: `calc(${part(loop.b ?? total)} - ${part(loop.a)})` }} />}
          <input
            type="range"
            className="player-range absolute inset-0 h-full w-full"
            min={0}
            max={Math.max(1, Math.round(total * 10) / 10)}
            step={0.1}
            value={Math.min(time, total)}
            aria-label={t("playbackPosition")}
            aria-valuetext={t("timeOf", { now: clock(time), total: clock(total) })}
            onChange={(e) => player.seek(Number(e.target.value))}
          />
        </div>
        <span className="w-10 text-end">{clock(total)}</span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-0.5 gap-y-1 sm:gap-x-2">
        <div role="group" aria-label={t("speed")} className="flex rounded-full bg-muted p-0.5">
          {SPEEDS.map((v) => (
            <button key={v} type="button" aria-pressed={player.speed === v} onClick={() => player.setSpeed(v)} className="h-10 min-w-9 rounded-full px-1 text-xs sm:min-w-11 font-bold text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground">
              {v}x
            </button>
          ))}
        </div>
        <button type="button" className={round} aria-label={t("back5Seconds")} onClick={() => player.seek(time - 5)}>
          <RotateCcw aria-hidden className="size-5" />
        </button>
        <button
          type="button"
          data-testid="hymn-play"
          aria-label={player.playing || player.loading ? t("pause") : t("play")}
          aria-busy={player.loading}
          onClick={player.toggle}
          className="grid size-13 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform active:scale-95"
        >
          {player.loading ? <Loader2 aria-hidden className="size-6 animate-spin" /> : player.playing ? <Pause aria-hidden className="size-6 fill-current" /> : <Play aria-hidden className="ms-0.5 size-6 fill-current" />}
        </button>
        <button type="button" className={round} aria-label={t("forward5Seconds")} onClick={() => player.seek(time + 5)}>
          <RotateCw aria-hidden className="size-5" />
        </button>
        <div role="group" aria-label={t("repeatPart")} className="flex gap-1">
          <button type="button" className={mark} aria-pressed={loop.a !== null} aria-label={t("repeatFrom")} title={t("repeatFrom")} onClick={() => player.setLoop({ a: time, b: loop.b !== null && loop.b > time + 0.5 ? loop.b : null })}>
            A
          </button>
          <button
            type="button"
            className={mark}
            aria-pressed={loop.b !== null}
            aria-label={t("repeatTo")}
            title={t("repeatTo")}
            disabled={loop.a === null || time <= loop.a + 0.5}
            onClick={() => player.setLoop({ a: loop.a, b: time })}
          >
            B
          </button>
          {loop.a !== null && (
            <button type="button" className={round} aria-label={t("repeatOff")} title={t("repeatOff")} onClick={() => player.setLoop({ a: null, b: null })}>
              <X aria-hidden className="size-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

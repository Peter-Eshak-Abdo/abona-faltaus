"use client";
import { useTranslations } from "next-intl";
import { Loader2, Pause, Play, Square, Volume2 } from "lucide-react";
import ActionableErrorCard from "@/components/errors/ActionableErrorCard";
import { useTts } from "@/lib/audio/use-tts";
import { pause, resume, retry, setSpeed, speak, stop } from "@/lib/audio/tts-player";
import { TTS_SPEEDS, type TtsLang } from "@/lib/tts/text";
import { cn } from "@/lib/utils";

const IS_IOS = () =>
  typeof navigator !== "undefined" &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/**
 * Read-aloud controls for one text: Play/Pause, Stop, speed (0.75 to 1.25) and progress,
 * with a live status line for screen readers. Several instances can share the page: only the one
 * whose `id` is loaded shows itself as active.
 */
export default function TtsControls({ text, id, lang, personal, compact = false, className }: { text: string; id: string; lang?: TtsLang; personal?: boolean; compact?: boolean; className?: string }) {
  const t = useTranslations("Audio");
  const s = useTts();
  const mine = s.key === id;
  const status = mine ? s.status : "idle";

  const onPlay = () => {
    if (status === "playing" || status === "loading") pause();
    else if (status === "paused") resume();
    else speak(text, { key: id, lang, personal });
  };

  const label = status === "playing" || status === "loading" ? t("pause") : status === "paused" ? t("resume") : t("listen");
  const live =
    !mine ? "" :
    s.status === "loading" ? t("loading") :
    s.status === "playing" ? (s.deviceVoice ? t("deviceVoice") : t("playing")) :
    s.status === "paused" ? t("paused") :
    s.progress >= 1 ? t("finished") : "";

  const btn = "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-border bg-card px-3 text-sm font-bold text-card-foreground hover:bg-muted disabled:opacity-50";

  return (
    <div className={cn("flex flex-col gap-2", className)} data-tts-controls={id}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={cn(btn, mine && status !== "idle" && "border-primary text-primary")} onClick={onPlay} aria-label={label} aria-pressed={status === "playing"}>
          {status === "loading" ? <Loader2 size={16} className="animate-spin" aria-hidden /> : status === "playing" ? <Pause size={16} aria-hidden /> : status === "paused" ? <Play size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
          {!compact && <span>{label}</span>}
        </button>
        {mine && status !== "idle" && status !== "error" && (
          <button type="button" className={btn} onClick={stop} aria-label={t("stop")}>
            <Square size={14} aria-hidden />
          </button>
        )}
        {!compact && (
          <label className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <span className="sr-only">{t("speed")}</span>
            <select
              value={s.speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="min-h-11 rounded-full border border-border bg-card px-2 text-sm text-card-foreground"
              aria-label={t("speed")}
            >
              {TTS_SPEEDS.map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {mine && (status === "playing" || status === "paused" || status === "loading") && (
        <div
          role="progressbar"
          aria-label={t("progress")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(s.progress * 100)}
          className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full bg-primary transition-[width] duration-300" style={{ width: `${Math.round(s.progress * 100)}%` }} />
        </div>
      )}
      {mine && status === "error" && (
        <ActionableErrorCard compact code={s.error === "offline" ? "network.offline" : s.error === "blocked" ? "audio.blocked" : "audio.tts"} onRetry={retry} component="TtsControls" doing={`listen ${id}`} />
      )}
      <p className="text-xs text-muted-foreground empty:hidden" role="status" aria-live="polite">
        {live}
        {mine && status === "loading" && IS_IOS() && !compact ? ` ${t("iosHint")}` : ""}
      </p>
    </div>
  );
}

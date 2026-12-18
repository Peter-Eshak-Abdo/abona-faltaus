"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Copy, X } from "lucide-react";
import TtsControls from "@/components/audio/TtsControls";
import VerseText from "@/components/daily-verse/VerseText";
import EagleEmblem from "@/components/eagle/EagleEmblem";
import { useTts } from "@/lib/audio/use-tts";
import { pickDailyVerse, verseIn, verseShareText, verseSpeech, type DailyVerse, type VerseLang } from "@/lib/daily-verse";
import { EAGLE_OPEN_MS, type EagleFlight } from "@/lib/eagle";
import { copyText } from "@/lib/share";
import { toast } from "@/lib/toast";
import { loadDailyVersePool } from "@/lib/use-daily-verse";
import { usePreferences } from "@/lib/use-preferences";
import { cn } from "@/lib/utils";

const RISE_MS = 1500;
const LEAVE_MS = 650;
type Phase = "rising" | "open" | "leaving";

/** 10 seconds of reading time that stand still while `paused`. */
function useCountdown(running: boolean, paused: boolean, onEnd: () => void) {
  const left = useRef(EAGLE_OPEN_MS);
  const end = useEffectEvent(onEnd);
  useEffect(() => {
    if (!running || paused) return;
    const from = performance.now();
    const timer = setTimeout(end, left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(1500, left.current - (performance.now() - from));
    };
  }, [running, paused]);
}

/**
 * <EagleVerseNotification />: the golden eagle of the home page rises from the bottom to the top centre, folds its wings,
 * and the Verse of the Day opens below it for ten seconds. It stays while the pointer, a finger or the keyboard is on
 * it, or while the verse is being read aloud. Motion is transform and opacity only (styles: "Eagle" in globals.css);
 * with reduced motion it simply appears and disappears.
 */
export default function EagleVerseNotification({ flight, onDone }: { flight: EagleFlight; onDone: () => void }) {
  const t = useTranslations("Eagle");
  const locale = useLocale();
  const lang: VerseLang = locale === "en" || locale === "cop" ? locale : "ar";
  const { motion } = usePreferences();
  const [still] = useState(() => motion || window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [verse, setVerse] = useState<DailyVerse | null>(null);
  const [phase, setPhase] = useState<Phase>(still ? "open" : "rising");
  const [held, setHeld] = useState(false);
  const tts = useTts();
  const ttsId = `eagle:${flight.id}`;
  const heard = tts.key === ttsId && (tts.status === "loading" || tts.status === "playing");
  const done = useEffectEvent(onDone);

  useEffect(() => {
    let live = true;
    loadDailyVersePool().then(
      (pool) => {
        if (!live) return;
        const pushed = flight.body ? pool.find((v) => flight.body?.includes(v.ar)) : undefined;
        setVerse(pushed ?? pickDailyVerse(pool, flight.day));
      },
      () => live && done(), // no verse, no eagle
    );
    return () => {
      live = false;
    };
  }, [flight]);

  const started = verse !== null;
  useEffect(() => {
    if (!started) return;
    if (phase === "rising") {
      const timer = setTimeout(() => setPhase("open"), RISE_MS);
      return () => clearTimeout(timer);
    }
    if (phase === "leaving") {
      const timer = setTimeout(done, still ? 0 : LEAVE_MS);
      return () => clearTimeout(timer);
    }
  }, [started, phase, still]);

  const leave = () => setPhase("leaving");
  useCountdown(started && phase === "open", held || heard, leave);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") leave();
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const shown = verse && (verseIn(verse, lang) ?? verseIn(verse, "ar"));
  const onCopy = async () => {
    if (!verse) return;
    if (await copyText(verseShareText(verse, lang))) toast.success(t("copied"));
    else toast.error(t("copyFailed"));
  };
  const button = "inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold text-card-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <>
      {/* Read out once, politely; the card itself is not a live region, so its buttons are not announced. */}
      <p aria-live="polite" className="sr-only" lang={shown?.lang}>
        {shown && phase !== "leaving" ? `${t("title")}: ${shown.text} (${shown.ref})` : ""}
      </p>
      {verse && (
        <div data-testid="eagle" data-phase={phase} className={cn("eagle-scene", still && "eagle-still")}>
          <EagleEmblem />
          {phase !== "rising" && (
            <section
              aria-label={t("title")}
              data-testid="eagle-card"
              data-held={held || heard || undefined}
              className="eagle-card pointer-events-auto relative w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card p-4 text-card-foreground shadow-2xl"
              onPointerEnter={() => setHeld(true)}
              onPointerLeave={() => setHeld(false)}
              onPointerCancel={() => setHeld(false)}
              onFocus={() => setHeld(true)}
              onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHeld(false)}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-black text-primary-readable">{t("title")}</h2>
                <button type="button" onClick={leave} aria-label={t("close")} title={t("close")} className="grid size-11 place-items-center rounded-full hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <X aria-hidden className="size-5" />
                </button>
              </div>
              <div className="max-h-[38dvh] overflow-y-auto">
                <VerseText verse={verse} view={lang} textClassName="text-lg" />
              </div>
              <div className="mt-3 flex flex-wrap items-start gap-2">
                <button type="button" onClick={() => void onCopy()} className={button}>
                  <Copy aria-hidden className="size-4" /> {t("copy")}
                </button>
                <TtsControls {...verseSpeech(verse, lang)} id={ttsId} compact />
              </div>
              <div aria-hidden className="eagle-countdown" style={{ animationDuration: `${EAGLE_OPEN_MS}ms`, animationPlayState: held || heard ? "paused" : "running" }} />
            </section>
          )}
        </div>
      )}
    </>
  );
}

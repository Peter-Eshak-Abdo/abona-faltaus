// lib/audio/first-tap.ts — sounds that start by themselves (the quiz on the projector: tick, result, podium). Safari on the
// iPhone, in a tab and in the installed app, plays an <audio> element later only if that same element was started inside a
// tap. So a few elements are started, silent, at the first tap, and these are used again for every sound.
import { silentWav } from "@/lib/audio/silence";

const ready: HTMLAudioElement[] = [];
let armed = false;

/** Call when a page with such sounds opens. Nothing plays, and no other app's music stops, before the first tap on it. */
export function unlockAtFirstTap(elements = 3): () => void {
  if (armed || typeof window === "undefined") return () => {};
  armed = true;
  const events = ["touchend", "click", "keydown"] as const;
  const off = () => {
    armed = false;
    events.forEach((e) => window.removeEventListener(e, unlock, true));
  };
  const unlock = () => {
    off();
    while (ready.length < elements) {
      const el = new Audio(silentWav());
      ready.push(el);
      const stop = () => {
        if (el.src.startsWith("data:")) el.pause();
      };
      el.play().then(stop, stop);
    }
  };
  events.forEach((e) => window.addEventListener(e, unlock, { capture: true, passive: true }));
  return off;
}

/** An unlocked element that is free, or a new one (every other browser plays that too). */
export function soundElement(path: string): HTMLAudioElement {
  const el = ready.find((x) => x.paused || x.ended) ?? new Audio();
  el.onended = null;
  el.src = path;
  return el;
}

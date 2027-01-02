"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { findCachedAudioUrl } from "@/lib/audio-cache";
import type { ErrorCode } from "@/lib/errors/error-catalog";
import { sourcesOf } from "@/lib/hymns";

export const SPEEDS = [0.75, 1, 1.25] as const;

/**
 * One recording in one <audio> element. The sound goes straight to the speakers, never through Web Audio: browsers replace a
 * cross-site recording without CORS headers by silence there. A saved copy is used first, then the two hosts in turn.
 */
export function useHymnAudio(src: string) {
  const ref = useRef<HTMLAudioElement>(null);
  const source = useRef<{ queue: string[]; wanted: boolean; go: number | null }>({ queue: [], wanted: false, go: null });
  const [playing, setPlaying] = useState(false);
  /** Play was asked for and no sound has come yet. */
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<ErrorCode | null>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeedState] = useState<number>(1);
  const [loop, setLoop] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });

  const start = () => {
    const el = ref.current;
    if (!el) return;
    source.current.wanted = true;
    setFailure(null);
    setLoading(true);
    el.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        source.current.wanted = false;
        setLoading(false);
        setFailure("audio.blocked");
      }
      // Anything else also fires `error` on the element (next source) or is our own pause / change of hymn.
    });
  };

  const load = (el: HTMLAudioElement, name: string) => {
    const urls = sourcesOf(name);
    source.current = { queue: urls.slice(1), wanted: false, go: null };
    el.src = urls[0];
    void findCachedAudioUrl(urls).then((saved) => {
      const now = source.current;
      if (!saved || el.src !== urls[0] || saved === urls[0] || !el.paused) return;
      now.queue = urls.filter((u) => u !== saved);
      el.src = saved;
      if (now.wanted) start();
    });
  };

  const open = useEffectEvent(load);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    open(el, src);
    return () => {
      el.pause();
      el.removeAttribute("src");
    };
  }, [src]);

  // While it plays, the place is read at every frame: the highlighted word must not lag behind the cantor.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const el = ref.current;
      if (el) {
        if (loop.a !== null && loop.b !== null && el.currentTime >= loop.b) el.currentTime = loop.a;
        setTime((t) => (Math.abs(t - el.currentTime) >= 0.05 ? el.currentTime : t));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, loop]);

  const seek = (seconds: number, thenPlay = false) => {
    const el = ref.current;
    if (!el) return;
    const to = Math.max(0, duration ? Math.min(seconds, duration - 0.05) : seconds);
    // Before the length is known a phone ignores the jump: it is made when the first data arrives.
    if (el.readyState >= 1) el.currentTime = to;
    else source.current.go = to;
    setTime(to);
    if (thenPlay && el.paused) start();
  };
  const retry = () => {
    const el = ref.current;
    if (!el) return;
    load(el, src);
    start();
  };
  const pause = () => {
    source.current.wanted = false;
    setLoading(false);
    ref.current?.pause();
  };
  const toggle = () => {
    if (playing || loading) pause();
    else if (ref.current?.error) retry(); // the hosts failed before Play was pressed: ask them again
    else start();
  };
  const setSpeed = (next: number) => {
    setSpeedState(next);
    const el = ref.current;
    if (el) el.defaultPlaybackRate = el.playbackRate = next; // the default too: a new source starts with it
  };

  const ready = (el: HTMLAudioElement) => {
    setDuration(Number.isFinite(el.duration) ? el.duration : 0);
    if (source.current.go !== null) {
      el.currentTime = source.current.go;
      source.current.go = null;
    }
  };

  return {
    playing, loading, failure, time, duration, speed, loop, seek, toggle, pause, retry, setSpeed, setLoop,
    /** Always mounted: an element that was started by a tap may start again later without one (iOS). */
    audio: {
      ref,
      playsInline: true,
      preload: "metadata" as const,
      className: "hidden",
      onLoadedMetadata: (e: React.SyntheticEvent<HTMLAudioElement>) => ready(e.currentTarget),
      onDurationChange: (e: React.SyntheticEvent<HTMLAudioElement>) => ready(e.currentTarget),
      onWaiting: () => source.current.wanted && setLoading(true),
      onPlaying: () => {
        setLoading(false);
        setPlaying(true);
      },
      onPause: () => setPlaying(false),
      onSeeked: (e: React.SyntheticEvent<HTMLAudioElement>) => setTime(e.currentTarget.currentTime),
      onEnded: () => {
        if (loop.a !== null) return seek(loop.a, true);
        source.current.wanted = false;
        setPlaying(false);
      },
      onError: () => {
        const el = ref.current;
        if (!el?.getAttribute("src")) return; // emptied on purpose
        const next = source.current.queue.shift();
        if (next) {
          el.src = next;
          if (source.current.wanted) start();
          return;
        }
        setLoading(false);
        setPlaying(false);
        setFailure(navigator.onLine ? "audio.file" : "network.offline");
      },
    },
  };
}
export type HymnAudio = ReturnType<typeof useHymnAudio>;

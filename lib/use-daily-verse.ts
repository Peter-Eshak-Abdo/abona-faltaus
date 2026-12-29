"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { cairoDayNumber, DAILY_VERSES_URL, type DailyVerse, type DailyVerseFile } from "./daily-verse";
import { fetchWithTimeout } from "./fetch-timeout";

export type DailyVersePool = DailyVerse[] & { retired?: DailyVerse[] };
let poolPromise: Promise<DailyVersePool> | null = null;

/** The pool is a static file (precached by the service worker), fetched once per page load. */
export function loadDailyVersePool(): Promise<DailyVersePool> {
  poolPromise ??= fetchWithTimeout(DAILY_VERSES_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`daily verses ${r.status}`);
      return r.json() as Promise<DailyVerseFile>;
    })
    .then((j) => {
      const verses = (j.verses ?? []).filter((v) => v && typeof v.ar === "string" && v.ar.trim());
      if (!verses.length) throw new Error("daily verses empty");
      return Object.assign(verses, { retired: j.retired ?? [] });
    })
    .catch((err) => {
      poolPromise = null; // let the next attempt try again
      throw err;
    });
  return poolPromise;
}

export function useDailyVersePool(): { pool: DailyVersePool | null; failed: boolean; retry: () => void } {
  const [pool, setPool] = useState<DailyVersePool | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    loadDailyVersePool().then(
      (p) => {
        if (!live) return;
        setPool(p);
        setFailed(false);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);
  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((a) => a + 1);
  }, []);
  return { pool, failed, retry };
}

// The Cairo day changes at Cairo midnight, also while the page stays open (EC-03).
function subscribeDay(cb: () => void) {
  const id = window.setInterval(cb, 60_000);
  document.addEventListener("visibilitychange", cb);
  return () => {
    window.clearInterval(id);
    document.removeEventListener("visibilitychange", cb);
  };
}

export function useCairoDay(): number {
  return useSyncExternalStore(subscribeDay, () => cairoDayNumber(), () => cairoDayNumber());
}

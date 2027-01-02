"use client";

import { useEffect, useSyncExternalStore } from "react";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { cleanTiming, type Hymn, type Timing, type Timings } from "@/lib/hymns";

/**
 * The hymns and their timings, read once for the whole visit. The files are saved with the site (they work offline). What the
 * admin timed on the site itself (/api/hymn-timings) wins over the file, and is remembered for the next time without a connection.
 */
const KEPT = "hymn_timings";
let hymns: Hymn[] = [];
let timings: Timings = {};
let asked = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

function add(more: unknown) {
  if (!more || typeof more !== "object") return;
  const next = { ...timings };
  for (const h of hymns) {
    const timing = cleanTiming((more as Record<string, unknown>)[h.id], h.rows);
    if (timing) next[h.id] = timing;
  }
  timings = next;
  tell();
}

async function load() {
  const read = async (url: string) => {
    const res = await fetchWithTimeout(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  };
  try {
    const [list, file] = await Promise.all([read("/data/hymns.json"), read("/data/hymn-timings.json")]);
    hymns = list.hymns as Hymn[];
    add(file);
  } catch {
    asked = false; // the next slide or page asks again
    return;
  }
  try {
    add(JSON.parse(localStorage.getItem(KEPT) ?? "null"));
  } catch {
    // nothing kept, or storage is closed
  }
  try {
    const online = await read("/api/hymn-timings");
    add(online);
    localStorage.setItem(KEPT, JSON.stringify(online));
  } catch {
    // offline, or the table is not there yet: the file is enough
  }
}

function useLoaded() {
  useEffect(() => {
    if (asked) return;
    asked = true;
    void load();
  }, []);
}
const NO_HYMNS: Hymn[] = [];
const NO_TIMINGS: Timings = {};
export function useHymns(): Hymn[] {
  useLoaded();
  return useSyncExternalStore(subscribe, () => hymns, () => NO_HYMNS);
}
export function useTiming(id: string | undefined): Timing | undefined {
  useLoaded();
  const all = useSyncExternalStore(subscribe, () => timings, () => NO_TIMINGS);
  return id ? all[id] : undefined;
}
/** The timing tool has saved one: everything on the page follows it at once. */
export const keepTiming = (id: string, timing: Timing) => add({ [id]: timing });

"use client";

// Hydration-safe localStorage state (replaces "useEffect(() => setX(localStorage.getItem(k)), [])").
// Server render and hydration use `fallback`; the stored value appears right after hydration without
// a cascading effect render, and every hook instance reading the same key stays in sync (also across
// tabs via the `storage` event).
//
// `fallback` must be referentially stable (a module-level constant or primitive): it is returned as
// the server snapshot and React requires that snapshot to be cached.
import { useCallback, useSyncExternalStore } from "react";

type Parse<T> = (raw: string) => T;

const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

/** Calls back after any `useStoredState` value changes, in this tab or another. Returns the unsubscribe function. */
export const subscribeStored = (onChange: () => void) => subscribe(onChange);

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // private mode / blocked storage
  }
}

function readValue<T>(key: string, fallback: T, parse: Parse<T>): T {
  const raw = readRaw(key);
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  let value = fallback;
  if (raw !== null) {
    try {
      value = parse(raw);
    } catch {
      value = fallback;
    }
  }
  cache.set(key, { raw, value });
  return value;
}

const jsonParse = <T,>(raw: string) => JSON.parse(raw) as T;

export function useStoredState<T>(
  key: string,
  fallback: T,
  options: { parse?: Parse<T>; serialize?: (value: T) => string } = {},
): [T, (next: T | ((prev: T) => T)) => void] {
  const parse = options.parse ?? jsonParse<T>;
  const serialize = options.serialize ?? JSON.stringify;

  const value = useSyncExternalStore(
    subscribe,
    () => readValue(key, fallback, parse),
    () => fallback,
  );

  const setValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = readValue(key, fallback, parse);
      const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      try {
        window.localStorage.setItem(key, serialize(resolved));
      } catch {
        // storage full/blocked: keep the in-memory value for this session
        cache.set(key, { raw: readRaw(key), value: resolved });
      }
      listeners.forEach((l) => l());
    },
    [key, fallback, parse, serialize],
  );

  return [value, setValue];
}

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** navigator.onLine as React state (assumed online during SSR/hydration). */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

const noopSubscribe = () => () => {};

/** false during SSR and hydration, true afterwards (replaces the `mounted` state + effect pattern). */
export function useIsClient(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

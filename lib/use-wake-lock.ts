"use client";
import { useEffect, useState } from "react";
import { useIsClient } from "@/lib/use-stored-state";

type Sentinel = { released: boolean; release: () => Promise<void>; addEventListener: (t: "release", cb: () => void) => void };
type WakeLockApi = { request: (type: "screen") => Promise<Sentinel> };

function wakeLockApi(): WakeLockApi | null {
  if (typeof navigator === "undefined") return null;
  const api = (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock;
  return api && typeof api.request === "function" ? api : null;
}

/**
 * Keeps the screen on while `enabled` (Screen Wake Lock API; Chrome/Edge/Android, Safari 16.4+).
 * The browser drops the lock whenever the page is hidden, so it is requested again when the page is
 * visible. Released on disable/unmount. Never throws: an unsupported browser or a refused request
 * (battery saver, no user activation) just reports `active: false`.
 */
export function useWakeLock(enabled: boolean): { supported: boolean; active: boolean } {
  const supported = useIsClient() && wakeLockApi() !== null; // false on the server and during hydration
  const [active, setActive] = useState(false);

  useEffect(() => {
    const api = wakeLockApi();
    if (!enabled || !api) return;
    let sentinel: Sentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (document.visibilityState !== "visible" || (sentinel && !sentinel.released)) return;
      try {
        const s = await api.request("screen");
        if (cancelled) {
          void s.release().catch(() => undefined);
          return;
        }
        sentinel = s;
        setActive(true);
        s.addEventListener("release", () => {
          if (!cancelled) setActive(false);
        });
      } catch {
        if (!cancelled) setActive(false);
      }
    };
    const onVisible = () => void acquire();

    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      setActive(false);
      if (sentinel && !sentinel.released) void sentinel.release().catch(() => undefined);
    };
  }, [enabled]);

  return { supported, active: enabled && active };
}

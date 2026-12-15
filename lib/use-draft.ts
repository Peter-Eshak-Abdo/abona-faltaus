"use client";

import { useCallback, useEffect } from "react";
import { useStoredState } from "@/lib/use-stored-state";

/**
 * Form state that survives a reload, a crash or a lost connection. Saved on every change under `key`;
 * clear() after a successful send. While something is written, leaving the page asks first.
 * `empty` must be a module-level constant or a primitive (see useStoredState).
 */
export function useDraft<T>(key: string, empty: T, { warn = true }: { warn?: boolean } = {}) {
  const [value, setValue] = useStoredState<T>(`draft:${key}`, empty);
  const dirty = JSON.stringify(value) !== JSON.stringify(empty);

  useEffect(() => {
    if (!warn || !dirty) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [warn, dirty]);

  const clear = useCallback(() => {
    setValue(empty);
    try {
      window.localStorage.removeItem(`draft:${key}`);
    } catch {
      // blocked storage: nothing was saved
    }
  }, [setValue, empty, key]);

  return [value, setValue, clear, dirty] as const;
}

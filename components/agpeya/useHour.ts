"use client";

import { useEffect, useState } from "react";
import type { AgpeyaHourText, AgpeyaSections } from "@/lib/agpeya-data";
import { fetchWithTimeout } from "@/lib/fetch-timeout";

const loaded = new Map<string, AgpeyaHourText>();

async function json<T>(name: string): Promise<T> {
  const res = await fetchWithTimeout(`/data/agpeya/${name}.json`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** The whole text of an hour; `null` until it is here. The files are in the app's own cache, so this works offline. */
export function useHour(id: string | null): { hour: AgpeyaHourText | null; failed: boolean; retry: () => void } {
  const [state, setState] = useState<{ id: string | null; failed: boolean; attempt: number }>({ id: null, failed: false, attempt: 0 });
  const { attempt } = state;
  useEffect(() => {
    if (!id || loaded.has(id)) return;
    let alive = true;
    Promise.all([json<AgpeyaHourText>(id), json<{ sections: AgpeyaSections }>("common")]).then(
      ([own, common]) => {
        loaded.set(id, { ...own, sections: { ...common.sections, ...own.sections } });
        if (alive) setState((s) => ({ ...s, id, failed: false }));
      },
      () => {
        if (alive) setState((s) => ({ ...s, id, failed: true }));
      },
    );
    return () => {
      alive = false;
    };
  }, [id, attempt]);
  return {
    hour: (id && loaded.get(id)) || null,
    failed: state.failed && state.id === id,
    retry: () => setState((s) => ({ ...s, failed: false, attempt: s.attempt + 1 })),
  };
}

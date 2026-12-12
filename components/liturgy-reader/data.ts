// Cached loaders for the liturgy reader. Each returns the same promise for the same key, so components can
// read them with React's use(); a failed load is evicted so the next render (or "retry") fetches again.

import type { LiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { DATA_BASE, deckUrl, type Catalog, type Deck, type ReadingSlot } from "@/lib/liturgies/books";

const cache = new Map<string, Promise<unknown>>();

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  let promise = cache.get(key) as Promise<T> | undefined;
  if (!promise) {
    promise = load().catch((err: unknown) => {
      cache.delete(key);
      throw err;
    });
    cache.set(key, promise);
  }
  return promise;
}

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export const loadCatalog = () => cached("catalog", () => getJson<Catalog>(`${DATA_BASE}/catalog.json`));

export const loadDeck = (id: string) => cached(`deck:${id}`, () => getJson<Deck>(deckUrl(id)));

export interface SynaxariumEntry {
  titleAr?: string;
  textAr?: string;
}

export interface DayReadings {
  readings?: Partial<Record<Exclude<ReadingSlot, "synaxarium">, string>>;
  coptic_readings?: Partial<Record<Exclude<ReadingSlot, "synaxarium">, string>>;
  synaxarium?: SynaxariumEntry[];
}

export const loadReadings = (day: LiturgicalDay) =>
  cached(`readings:${day.date}`, () =>
    getJson<DayReadings>("/api/readings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ copticMonth: day.coptic.month, copticDay: day.coptic.day, gregorianDate: day.date }),
    }),
  );

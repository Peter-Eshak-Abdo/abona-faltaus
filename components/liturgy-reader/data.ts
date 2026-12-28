// Cached loaders for the liturgy reader. Each returns the same promise for the same key, so components can
// read them with React's use(); a failed load is evicted so the next render (or "retry") fetches again.

import { fetchWithTimeout } from "@/lib/fetch-timeout";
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

/** Resolves once a service worker controls this page (never, where service workers are unavailable). */
export function whenControlled(): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return new Promise(() => undefined);
  if (navigator.serviceWorker.controller) return Promise.resolve();
  return new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }));
}

// On a first visit the books load before the service worker takes control, so it never sees them. Request them
// again once it does, so they are kept for offline use.
const beforeControl = new Set<string>();
function keepForOffline(url: string) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator) || navigator.serviceWorker.controller) return;
  if (beforeControl.size === 0) {
    whenControlled().then(() => {
      for (const u of beforeControl) fetch(u).catch(() => undefined);
      beforeControl.clear();
    });
  }
  beforeControl.add(url);
}

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  keepForOffline(url);
  const res = await fetchWithTimeout(url, init);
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

/** GET (not POST) so the service worker can keep the day's readings for offline use. */
export const readingsUrl = (day: Pick<LiturgicalDay, "date">) => `/api/readings?date=${day.date}`;

export const loadReadings = (day: LiturgicalDay) => cached(`readings:${day.date}`, () =>
    // Never opened with a connection: build the day from the saved Bible books (loaded only then).
    getJson<DayReadings>(readingsUrl(day)).catch(async (err: unknown) => {
      const { readingsOnDevice } = await import("@/lib/katameros/client");
      const [y, m, d] = day.date.split("-").map(Number);
      return readingsOnDevice(new Date(y, m - 1, d)).catch(() => {
        throw err;
      });
    }),
  );

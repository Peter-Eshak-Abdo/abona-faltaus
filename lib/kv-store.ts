// lib/kv-store.ts — lazy IndexedDB key/value store (localforage) for client components.
// localforage probes `localStorage` as soon as it is imported; importing it at module scope in a
// server-rendered client component runs that probe on the server (Node >= 25 then warns about its
// experimental localStorage global). Loading it on first use keeps it out of SSR and out of the
// initial bundle.
import { STORAGE_FULL } from "@/lib/storage-guard";

type LocalForage = typeof import("localforage");

let instance: Promise<LocalForage> | null = null;
const load = () => (instance ??= import("localforage").then((m) => (m.default ?? m) as LocalForage));

const kv = {
  async getItem<T>(key: string): Promise<T | null> {
    return (await load()).getItem<T>(key);
  },
  async setItem<T>(key: string, value: T): Promise<T> {
    try {
      return await (await load()).setItem<T>(key, value);
    } catch (err) {
      if ((err as { name?: string } | null)?.name === "QuotaExceededError") window.dispatchEvent(new Event(STORAGE_FULL));
      throw err;
    }
  },
  async removeItem(key: string): Promise<void> {
    return (await load()).removeItem(key);
  },
};

export default kv;

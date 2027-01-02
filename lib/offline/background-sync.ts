// lib/offline/background-sync.ts — changes made without a connection, kept in IndexedDB and sent later.
// Runs in pages AND in the service worker (no React, no localStorage):
//   * Chrome / Android: the worker's `sync` event (tag SYNC_TAG) sends them, even with the site closed;
//   * iOS / Firefox (no Background Sync): the page sends them on `online`, on opening and on returning to the tab.
// Every entry's id is sent as `Idempotency-Key`; the routes use it so that a replay is never stored twice.

import { fetchWithTimeout } from "../fetch-timeout";

export const SYNC_TAG = "abona-faltaus-sync";
export const SYNC_EVENT = "abona:outbox";
const CHANNEL = "abona-outbox";
const DB = "abona-outbox";
const STORE = "requests";

export const SYNC_KINDS = ["review", "quiz", "settings", "bookmark", "form", "saraha", "report", "feedback", "community"] as const;
export type SyncKind = (typeof SYNC_KINDS)[number];

export interface OutboxEntry {
  /** UUID: primary key here, idempotency key on the server. */
  id: string;
  kind: SyncKind;
  url: string;
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  body: unknown;
  createdAt: number;
  attempts: number;
  /** Not before this time (exponential backoff). */
  nextAt: number;
  /** A newer entry with the same key replaces this one (the last edit of a review, the latest settings). */
  replaceKey?: string;
}
export interface SyncChange {
  pending: number;
  sent: SyncKind[];
  /** Refused by the server for good (invalid, not allowed): trying again cannot help. */
  rejected: SyncKind[];
}
export type SyncRequest = Pick<OutboxEntry, "kind" | "url" | "body"> & Partial<Pick<OutboxEntry, "id" | "method" | "replaceKey">>;

const BASE_MS = 5_000;
const MAX_MS = 60 * 60_000;
export const MAX_ATTEMPTS = 12;
const REQUEST_TIMEOUT_MS = 20_000;

/** 5 s, 10 s, 20 s … up to an hour, ±20 % so that many devices do not come back at the same moment. */
export function backoffMs(attempts: number, random = Math.random()): number {
  return Math.round(Math.min(MAX_MS, BASE_MS * 2 ** Math.max(0, attempts - 1)) * (0.8 + 0.4 * random));
}

/** What an HTTP answer means for an entry. 401 waits: the visitor may sign in again. */
export function verdict(status: number): "sent" | "retry" | "rejected" {
  if ((status >= 200 && status < 300) || status === 409) return "sent";
  if (status === 401 || status === 408 || status === 425 || status === 429 || status >= 500) return "retry";
  return "rejected";
}

// ---- IndexedDB ---------------------------------------------------------------------------------
const wait = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => Promise<T>): Promise<T> {
  const open = indexedDB.open(DB, 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore(STORE, { keyPath: "id" });
  };
  const db = await wait(open);
  try {
    const tx = db.transaction(STORE, mode);
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
    const result = await run(tx.objectStore(STORE));
    await done;
    return result;
  } finally {
    db.close();
  }
}

export const outboxSupported = (): boolean => typeof indexedDB !== "undefined";

export async function pendingEntries(): Promise<OutboxEntry[]> {
  if (!outboxSupported()) return [];
  const all = await withStore("readonly", (s) => wait(s.getAll() as IDBRequest<OutboxEntry[]>));
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

function announce(change: SyncChange): void {
  try {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage(change);
    channel.close();
  } catch {
    // no BroadcastChannel: the page that made the change still hears the event below
  }
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: change }));
}

/** Changes of the queue from this page, other tabs and the service worker. Returns the unsubscribe function. */
export function onOutboxChange(listener: (change: SyncChange) => void): () => void {
  const local = (e: Event) => listener((e as CustomEvent<SyncChange>).detail);
  window.addEventListener(SYNC_EVENT, local);
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (e: MessageEvent<SyncChange>) => listener(e.data);
  } catch {
    // older browser: this page's own events are enough
  }
  return () => {
    window.removeEventListener(SYNC_EVENT, local);
    channel?.close();
  };
}

export async function enqueue(request: SyncRequest, now = Date.now()): Promise<OutboxEntry> {
  const entry: OutboxEntry = {
    id: request.id ?? crypto.randomUUID(),
    kind: request.kind,
    url: request.url,
    method: request.method ?? "POST",
    body: request.body,
    createdAt: now,
    attempts: 0,
    nextAt: now,
    ...(request.replaceKey && { replaceKey: request.replaceKey }),
  };
  await withStore("readwrite", async (s) => {
    if (entry.replaceKey) {
      const old = (await wait(s.getAll() as IDBRequest<OutboxEntry[]>)).filter((e) => e.replaceKey === entry.replaceKey);
      for (const e of old) s.delete(e.id);
    }
    s.put(entry);
  });
  announce({ pending: (await pendingEntries()).length, sent: [], rejected: [] });
  await registerSync();
  return entry;
}

/** Asks the browser to wake the worker when there is a connection. Nothing happens where it is not supported. */
export async function registerSync(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !navigator.serviceWorker?.controller) return false;
    const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } };
    if (!reg.sync) return false;
    await reg.sync.register(SYNC_TAG);
    return true;
  } catch {
    return false; // permission or private mode: the page's own listeners send the queue
  }
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

function send(entry: Pick<OutboxEntry, "id" | "url" | "method" | "body">, fetcher: Fetch): Promise<Response> {
  return fetcher(entry.url, {
    method: entry.method,
    headers: { "Content-Type": "application/json", "Idempotency-Key": entry.id },
    body: JSON.stringify(entry.body),
    credentials: "same-origin",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

let running: Promise<SyncChange> | null = null;

async function drain(fetcher: Fetch, now: () => number, force: boolean): Promise<SyncChange> {
  const change: SyncChange = { pending: 0, sent: [], rejected: [] };
  for (const entry of await pendingEntries()) {
    if (!force && entry.nextAt > now()) continue;
    let outcome: "sent" | "retry" | "rejected" | "offline" = "offline";
    let retryAfter = 0;
    try {
      const res = await send(entry, fetcher);
      outcome = verdict(res.status);
      retryAfter = Math.min(MAX_MS, (Number(res.headers.get("retry-after")) || 0) * 1000);
    } catch {
      // no answer at all: still offline
    }
    const attempts = entry.attempts + 1;
    if (outcome === "retry" && attempts >= MAX_ATTEMPTS) outcome = "rejected";
    if (outcome === "sent" || outcome === "rejected") {
      await withStore("readwrite", async (s) => s.delete(entry.id));
      change[outcome].push(entry.kind);
      continue;
    }
    await withStore("readwrite", async (s) => {
      // It may have been replaced by a newer edit while this one was on its way.
      if (await wait(s.get(entry.id))) s.put({ ...entry, attempts: outcome === "offline" ? entry.attempts : attempts, nextAt: now() + Math.max(retryAfter, backoffMs(attempts)) });
    });
    if (outcome === "offline") break; // the others would fail as well; order is kept
  }
  change.pending = (await pendingEntries()).length;
  if (change.sent.length || change.rejected.length) announce(change);
  return change;
}

/** Sends what is due, oldest first. The worker and the tabs never send at the same time (Web Locks). */
export function flushOutbox({ fetcher = (u, i) => fetchWithTimeout(u, i), now = Date.now, force = false }: { fetcher?: Fetch; now?: () => number; force?: boolean } = {}): Promise<SyncChange> {
  if (!outboxSupported()) return Promise.resolve({ pending: 0, sent: [], rejected: [] });
  running ??= (async () => {
    const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
    return locks ? locks.request(DB, () => drain(fetcher, now, force)) : drain(fetcher, now, force);
  })().finally(() => {
    running = null;
  });
  return running;
}

export type SendResult = { status: "sent"; response: Response } | { status: "refused"; response: Response } | { status: "queued"; id: string };

/**
 * Sends a change now, or keeps it for later when there is no connection. An answer from the server is returned as
 * it is ("refused" = an error the screen must explain); only a missing connection puts the change in the queue.
 */
export async function sendOrQueue(request: SyncRequest, fetcher: Fetch = (u, i) => fetchWithTimeout(u, i)): Promise<SendResult> {
  const id = request.id ?? crypto.randomUUID();
  if (typeof navigator === "undefined" || navigator.onLine !== false) {
    try {
      const response = await send({ id, url: request.url, method: request.method ?? "POST", body: request.body }, fetcher);
      return { status: response.ok ? "sent" : "refused", response };
    } catch {
      // the request never got an answer
    }
  }
  await enqueue({ ...request, id });
  return { status: "queued", id };
}

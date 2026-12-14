// lib/dedupe-fetch.ts — collapse identical concurrent client GETs into one request.
//
// Pages that load data from an effect can fire the same request 2–4 times per visit (StrictMode
// double-mount in dev, auth state settling, re-renders that re-run an effect). `fetchJsonOnce`
// shares one in-flight promise per key and reuses a settled result for `ttlMs`, so the network
// sees a single request. Errors are never cached.

type Entry = { promise: Promise<unknown>; settledAt: number | null };
const inflight = new Map<string, Entry>();

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`HTTP ${status}`);
  }
}

export function fetchJsonOnce<T = unknown>(url: string, { ttlMs = 1500, init }: { ttlMs?: number; init?: RequestInit } = {}): Promise<T> {
  const now = Date.now();
  const hit = inflight.get(url);
  if (hit && (hit.settledAt === null || now - hit.settledAt < ttlMs)) return hit.promise as Promise<T>;

  const entry: Entry = { promise: Promise.resolve(), settledAt: null };
  entry.promise = fetch(url, { credentials: "same-origin", ...init })
    .then(async (res) => {
      const body: unknown = await res.json().catch(() => null);
      if (!res.ok) throw new HttpError(res.status, body);
      return body;
    })
    .then(
      (body) => {
        entry.settledAt = Date.now();
        return body;
      },
      (err: unknown) => {
        inflight.delete(url);
        throw err;
      },
    );
  inflight.set(url, entry);
  return entry.promise as Promise<T>;
}

/** Drop cached results (call after a mutation so the next load is fresh). */
export function invalidateFetchOnce(prefix = ""): void {
  for (const key of inflight.keys()) if (key.startsWith(prefix)) inflight.delete(key);
}

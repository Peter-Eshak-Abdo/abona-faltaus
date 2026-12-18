// lib/audio-cache.ts — the one Cache Storage bucket for offline hymn audio.
//
// Why a new bucket: the old "archive-audio-cache" accepted opaque responses (status 0). An <audio>
// element fetches cross-origin media in no-cors mode with a `Range` header, so the service worker
// stored opaque *206 fragments* as if they were whole files. Reading one back gave an empty blob;
// playing an empty `blob:` URL is what raised `net::ERR_REQUEST_RANGE_NOT_SATISFIABLE`.
//
// Rules now: only complete, readable (CORS) 200 responses are stored, under the remote URL, and the
// player uses that URL directly — the service worker's RangeRequestsPlugin answers seeks from the
// cached copy. No blob: URLs, nothing to revoke, nothing to leak.

export const AUDIO_CACHE = "hymn-audio-v2";
const LEGACY_AUDIO_CACHE = "archive-audio-cache";

let migration: Promise<void> | null = null;

/** True when a cached response is a complete, readable copy that can serve range requests. */
export function isPlayableCopy(res: Response | undefined | null): res is Response {
  if (!res || res.type === "opaque" || res.type === "opaqueredirect" || res.status !== 200) return false;
  const length = res.headers.get("content-length");
  return length === null || Number(length) > 0;
}

/** Moves the user's valid downloads out of the legacy bucket once, then deletes it. */
function migrateLegacyCache(): Promise<void> {
  if (!migration) {
    migration = (async () => {
      if (!(await caches.has(LEGACY_AUDIO_CACHE))) return;
      const legacy = await caches.open(LEGACY_AUDIO_CACHE);
      const current = await caches.open(AUDIO_CACHE);
      for (const request of await legacy.keys()) {
        const res = await legacy.match(request);
        if (isPlayableCopy(res)) await current.put(request, res);
      }
      await caches.delete(LEGACY_AUDIO_CACHE);
    })().catch((err: unknown) => {
      console.warn("Audio cache migration skipped:", err);
    });
  }
  return migration;
}

export async function openAudioCache(): Promise<Cache> {
  await migrateLegacyCache();
  return caches.open(AUDIO_CACHE);
}

/** The first URL in `urls` that has a playable offline copy, or null. */
export async function findCachedAudioUrl(urls: string[]): Promise<string | null> {
  if (typeof window === "undefined" || !("caches" in window)) return null;
  try {
    const cache = await openAudioCache();
    for (const url of urls) {
      if (isPlayableCopy(await cache.match(url))) return url;
    }
  } catch (err) {
    console.warn("Audio cache lookup failed:", err);
  }
  return null;
}

/**
 * Downloads `urls` in order (CORS mode) and stores the first complete copy. Hosts without CORS
 * headers (the R2 bucket) fail fast here instead of storing an unreadable opaque body.
 */
export async function downloadAudio(urls: string[], signal?: AbortSignal, onProgress?: (done: number, total: number) => void): Promise<string> {
  const cache = await openAudioCache();
  let lastError: unknown = null;
  for (const url of urls) {
    try {
      const res: Response = await fetch(url, { mode: "cors", signal });
      const status = res.status;
      if (!isPlayableCopy(res)) throw new Error(`HTTP ${status}`);
      const total = Number(res.headers.get("content-length")) || 0;
      const type = res.headers.get("content-type")?.startsWith("audio/") ? (res.headers.get("content-type") as string) : "audio/mpeg";
      const chunks: BlobPart[] = [];
      let size = 0;
      const reader = res.body?.getReader();
      if (reader) {
        for (let part = await reader.read(); !part.done; part = await reader.read()) {
          chunks.push(part.value as Uint8Array<ArrayBuffer>);
          size += part.value.byteLength;
          if (total) onProgress?.(Math.min(size, total), total);
        }
      } else {
        const whole = await res.arrayBuffer();
        chunks.push(whole);
        size = whole.byteLength;
      }
      if (size === 0) throw new Error("empty audio");
      if (total && !res.headers.get("content-encoding") && size < total) throw new Error("incomplete audio");
      const headers = { "Content-Type": type, "Content-Length": String(size), "Accept-Ranges": "bytes" };
      await cache.put(url, new Response(new Blob(chunks, { type }), { headers }));
      return url;
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("تعذر جلب ملف الصوت من السيرفر");
}

export async function deleteAudio(urls: string[]): Promise<void> {
  const cache = await openAudioCache();
  await Promise.all(urls.map((u) => cache.delete(u)));
}

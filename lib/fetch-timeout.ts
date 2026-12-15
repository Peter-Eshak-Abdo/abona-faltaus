"use client";

/** Long enough for a slow 3G round trip, short enough that "connected but dead" Wi-Fi ends in a Retry. */
export const FETCH_TIMEOUT_MS = 20_000;
/** AI routes stop by themselves after 60 s (maxDuration); the browser waits a little longer than that. */
export const AI_TIMEOUT_MS = 70_000;

/** fetch() that gives up: a request on a dead connection otherwise hangs for minutes with no message. */
export function fetchWithTimeout(input: string, init: RequestInit = {}, ms = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("Timed out", "TimeoutError")), ms);
  const onAbort = () => controller.abort(init.signal?.reason);
  if (init.signal?.aborted) onAbort();
  else init.signal?.addEventListener("abort", onAbort, { once: true });
  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", onAbort);
  });
}

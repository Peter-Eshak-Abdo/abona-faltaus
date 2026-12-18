import { UUID_RE } from "@/lib/api-guard";

/** The id the offline queue gives a request (lib/offline/background-sync.ts); null when there is none or it is not a UUID. */
export function idempotencyKey(request: Request): string | null {
  const key = request.headers.get("idempotency-key");
  return key && UUID_RE.test(key) ? key.toLowerCase() : null;
}

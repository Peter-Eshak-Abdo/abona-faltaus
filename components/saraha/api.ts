import { fetchWithTimeout } from "@/lib/fetch-timeout";

export class SarahaError extends Error {
  constructor(readonly status: number, readonly code: string | undefined, message: string) {
    super(message);
  }
}
async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithTimeout(url, init);
  const body = (await res.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
  if (!res.ok || !body) throw new SarahaError(res.status, body?.code, body?.error ?? "");
  return body;
}
export const getSaraha = <T,>(query: string) => call<T>(`/api/saraha?${query}`);
export const sarahaAction = <T = { success: true }>(body: Record<string, unknown>) => call<T>("/api/saraha", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

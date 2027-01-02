// lib/forms-client.ts — the calls of the form pages to /api/forms. An answer that is no success throws a FormsError with
// the route's own code; its text is already written for the reader.
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import type { ChurchForm, ChurchFormResponse } from "@/types/forms";

export class FormsError extends Error {
  constructor(readonly status: number, readonly code: string | undefined, message: string) {
    super(message);
  }
}
async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithTimeout(url, init);
  const body = (await res.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
  if (!res.ok || !body) throw new FormsError(res.status, body?.code, body?.error ?? "");
  return body;
}
export const formsAction = <T = { success: true }>(body: Record<string, unknown>) => call<T>("/api/forms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const myForms = () => call<{ forms: ChurchForm[] }>("/api/forms?mine=1");
export const readForm = (id: string) => call<{ form: ChurchForm; responses: ChurchFormResponse[]; marks?: boolean; owner?: boolean }>(`/api/forms?id=${encodeURIComponent(id)}`);

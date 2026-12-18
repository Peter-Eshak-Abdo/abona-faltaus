// Signing in through Google / GitHub: is the provider usable, and what its answer means. No I/O except `probeProvider`.
import { classifyError, isErrorCode, type ErrorCode } from "@/lib/errors/error-catalog";

export const OAUTH_PROVIDERS = ["google", "github"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];
export const isOAuthProvider = (v: unknown): v is OAuthProvider => (OAUTH_PROVIDERS as readonly unknown[]).includes(v);

const isHost = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/**
 * Google shows its own dead end ("Error 401: deleted_client") and never sends the visitor back, so it cannot be caught
 * on return. It can be seen before leaving: for a client it does not accept, Google answers the authorize request with
 * a redirect to /signin/oauth/error.
 */
export function providerRefused(provider: OAuthProvider, location: string | null): boolean {
  if (!location) return false;
  let url: URL;
  try {
    url = new URL(location);
  } catch {
    return false;
  }
  return provider === "google" && isHost(url.hostname, "google.com") && /\/oauth\/error(?:\/|$)/.test(url.pathname);
}

/** True = usable or unknown (never block signing in because the check itself failed), false = certainly refused. */
export async function probeProvider(provider: OAuthProvider, supabaseUrl: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  const step = (url: string) => fetcher(url, { redirect: "manual", signal: AbortSignal.timeout(4_000), cache: "no-store" });
  try {
    const first = await step(`${supabaseUrl}/auth/v1/authorize?provider=${provider}`);
    if (first.status === 400 || first.status === 422) return false; // the provider is switched off in Supabase
    const target = first.headers.get("location");
    if (!target || new URL(target).protocol !== "https:") return true;
    if (provider !== "google" || !isHost(new URL(target).hostname, "google.com")) return true;
    return !providerRefused(provider, (await step(target)).headers.get("location"));
  } catch {
    return true;
  }
}

/** Why the provider (or an e-mail link) sent the visitor back without a session; null when the address has no error. */
export function returnedError(params: URLSearchParams): ErrorCode | null {
  const error = params.get("error");
  const code = params.get("error_code");
  if (!error && !code) return null;
  const short = `auth.${error}`;
  if (isErrorCode(short)) return short;
  if (error === "access_denied" && !code) return "auth.oauth_cancelled";
  return classifyError({ code: code ?? error ?? "", message: `${error ?? ""} ${params.get("error_description") ?? ""}` }, "oauth", true);
}

/** Our own short word for an error, safe to put in an address: "auth.oauth_failed" → "oauth_failed". */
export const errorParam = (code: ErrorCode): string => (code.startsWith("auth.") ? code.slice(5) : "oauth_failed");

// lib/supabaseAdmin.ts — service-role Supabase client. SERVER ONLY (route handlers, after an
// ownership/auth check). Created lazily on first use: importing this module must never throw,
// otherwise a missing secret breaks `next build` ("Failed to collect page data") and every route
// that merely imports it, instead of failing only the request that needs admin access.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** The names this secret has had; the last one is a misspelling still present in some environments. */
const KEY_NAMES = ["SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SERVICE_ROLE_SECRET", "SUPABASE_SERVIC_ROLE_SECRET"] as const;

/** Is this the secret key of this project? A publishable key, or another project's, can never work here. */
function isServiceKey(key: string, url: string): boolean {
  if (key.startsWith("sb_secret_")) return true;
  try {
    const claims = JSON.parse(Buffer.from(key.split(".")[1] ?? "", "base64url").toString("utf8")) as { role?: unknown; ref?: unknown };
    return claims.role === "service_role" && (typeof claims.ref !== "string" || url.includes(`//${claims.ref}.`));
  } catch {
    return false;
  }
}

/** Every key that is set, without the quotes and spaces that come with copying; the plausible ones first. */
export function serviceKeys(url: string, env: Record<string, string | undefined> = process.env): string[] {
  const keys = [...new Set(KEY_NAMES.map((n) => (env[n] ?? "").trim().replace(/^(["'])(.*)\1$/, "$2").trim()).filter(Boolean))];
  return [...keys.filter((k) => isServiceKey(k, url)), ...keys.filter((k) => !isServiceKey(k, url))];
}

/**
 * Sends each request with the key that works. A key that was replaced in Supabase but not in the host's settings is
 * answered with 401 "Invalid API key"; the next one is then tried and remembered, instead of every feature behind this
 * client being down (December 2026: community, push subscriptions, quiz answers).
 */
export function withKeys(keys: readonly string[], fetcher: typeof fetch = (...args) => fetch(...args)): typeof fetch {
  let active = 0;
  return async (input, init) => {
    for (let tries = 0; ; tries++) {
      const index = active;
      const headers = new Headers(init?.headers);
      headers.set("apikey", keys[index]);
      headers.set("authorization", `Bearer ${keys[index]}`);
      const res = await fetcher(input, { ...init, headers });
      if (res.status !== 401 || tries >= keys.length - 1) return res;
      const text = await res.clone().text().catch(() => "");
      if (!/invalid api key/i.test(text)) return res;
      if (active === index) active = (index + 1) % keys.length;
      console.error("[supabaseAdmin] the service key is refused; trying the next one. Update SUPABASE_SERVICE_ROLE_KEY in the host's settings.");
    }
  };
}

let client: SupabaseClient | null = null;

function getAdminClient(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const keys = url ? serviceKeys(url) : [];
  if (!url || !keys.length) {
    throw new Error("Supabase admin client is not configured (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).");
  }
  client = createClient(url, keys[0], {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(keys.length > 1 && { global: { fetch: withKeys(keys) } }),
  });
  return client;
}

export const supabaseAdmin: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const real = getAdminClient();
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

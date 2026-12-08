// lib/supabaseAdmin.ts — service-role Supabase client. SERVER ONLY (route handlers, after an
// ownership/auth check). Created lazily on first use: importing this module must never throw,
// otherwise a missing secret breaks `next build` ("Failed to collect page data") and every route
// that merely imports it, instead of failing only the request that needs admin access.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

function getAdminClient(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_SECRET ||
    process.env.SUPABASE_SERVIC_ROLE_SECRET; // legacy misspelling still present in some envs
  if (!url || !serviceRoleKey) {
    throw new Error("Supabase admin client is not configured (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).");
  }
  client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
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

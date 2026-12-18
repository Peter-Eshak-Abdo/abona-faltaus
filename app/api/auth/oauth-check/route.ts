import { NextResponse } from "next/server";
import { guardRateLimit } from "@/lib/api-guard";
import { isOAuthProvider, probeProvider, type OAuthProvider } from "@/lib/auth/oauth";

// Asked just before leaving for Google: a deleted or mistyped OAuth client is a dead end there, so the visitor stays
// here and gets the e-mail form instead.
const FRESH_MS = 5 * 60_000;
const known = new Map<OAuthProvider, { ok: boolean; at: number }>();

export async function GET(request: Request) {
  const limited = guardRateLimit(request, "oauth-check", 20);
  if (limited) return limited;
  const provider = new URL(request.url).searchParams.get("provider");
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!isOAuthProvider(provider) || !supabaseUrl) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  let last = known.get(provider);
  if (!last || Date.now() - last.at > FRESH_MS) {
    last = { ok: await probeProvider(provider, supabaseUrl), at: Date.now() };
    known.set(provider, last);
  }
  return NextResponse.json({ ok: last.ok }, { headers: { "Cache-Control": "no-store" } });
}

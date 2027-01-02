import { NextResponse } from "next/server";
import { guardMutation, guardRateLimit } from "@/lib/api-guard";
import { isAdminUser } from "@/lib/api-helpers";
import { cleanTiming, type Hymn, type Timings } from "@/lib/hymns";
import { notMigrated } from "@/lib/reviews";
import { supabase } from "@/lib/supabase";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import data from "@/public/data/hymns.json";

export const runtime = "nodejs";

const hymnOfId = (id: unknown) => (data.hymns as Hymn[]).find((h) => h.id === id);

/** The timings tapped on the site. Empty until the migration is applied: the file public/data/hymn-timings.json is enough then. */
export async function GET(request: Request) {
  // Every page of prayers asks for it, and a whole church may share one address; the edge cache answers most of them.
  const limited = guardRateLimit(request, "hymn-timings", 600);
  if (limited) return limited;
  const out: Timings = {};
  const { data: rows, error } = await supabase.from("hymn_timings").select("hymn_id, timing").limit(1000);
  if (error && !notMigrated(error)) console.error("[hymn-timings]", error.code, error.message);
  for (const row of rows ?? []) {
    const hymn = hymnOfId(row.hymn_id);
    const timing = hymn && cleanTiming(row.timing, hymn.rows);
    if (timing) out[hymn.id] = timing;
  }
  return NextResponse.json(out, { headers: { "Cache-Control": error ? "no-store" : "public, max-age=60, s-maxage=300, stale-while-revalidate=86400" } });
}

/** The admin saves the timing of a hymn, or takes it back (`timing: null`), which brings the file's one again. */
export async function PUT(request: Request) {
  const refused = guardMutation(request, "hymn-timings-save", { perMinute: 20, maxBytes: 200_000 });
  if (refused) return refused;
  const { data: auth } = await (await createClient()).auth.getUser();
  if (!auth.user || !isAdminUser(auth.user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { id?: unknown; timing?: unknown } | null;
  const hymn = hymnOfId(body?.id);
  const timing = hymn && body?.timing ? cleanTiming(body.timing, hymn.rows) : null;
  if (!hymn || (body?.timing !== null && !timing)) return NextResponse.json({ error: "Invalid timing" }, { status: 400 });
  try {
    const table = supabaseAdmin.from("hymn_timings");
    const { error } = timing
      ? await table.upsert({ hymn_id: hymn.id, timing, updated_by: auth.user.id, updated_at: new Date().toISOString() })
      : await table.delete().eq("hymn_id", hymn.id);
    if (!error) return NextResponse.json({ ok: true });
    console.error("[hymn-timings]", error.code, error.message);
    return NextResponse.json({ error: "Not saved", code: notMigrated(error) ? "not_ready" : "failed" }, { status: 503 });
  } catch (err) {
    console.error("[hymn-timings]", err);
    return NextResponse.json({ error: "Not saved", code: "not_ready" }, { status: 503 });
  }
}

import { NextResponse } from "next/server";
import { guardMutation, guardRateLimit, UUID_RE } from "@/lib/api-guard";
import { cleanClass } from "@/lib/class-room";
import { notMigrated } from "@/lib/reviews";
import { isPlausibleEmail, stripTags } from "@/lib/strip-tags";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

// The register of a class holds children's names and telephone numbers. Every query runs as the signed-in account under row
// level security (20270102000000_ministry_tools.sql): only the owner and the servants the owner named reach a class.
const COLUMNS = "id, owner_id, name, servants, data, version, updated_at";
const MAX_BYTES = 1_600_000;
interface Row {
  id: string;
  owner_id: string;
  name: string;
  servants: string[] | null;
  data: unknown;
  version: number;
  updated_at: string;
}
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const signInFirst = () => json({ error: "Sign in first", code: "signed_out" }, 401);
const missing = () => json({ error: "No such class", code: "missing" }, 404);
function failed(where: string, error: { code?: string; message?: string }) {
  if (error.message?.includes("quota_")) return json({ error: "Too many classes", code: "quota" }, 429);
  console.error(`[class-rooms] ${where}`, error.code, error.message);
  return json({ error: "The classes are unavailable right now", code: notMigrated(error) ? "not_ready" : "failed" }, 503);
}
const toRoom = (r: Row, me: string) => ({ id: r.id, name: r.name, servants: r.servants ?? [], data: cleanClass(r.data) ?? cleanClass({ members: [] }), version: r.version, updated: Date.parse(r.updated_at), owner: r.owner_id === me });

async function session() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}

export async function GET(request: Request) {
  const limited = guardRateLimit(request, "class-rooms-read", 60);
  if (limited) return limited;
  const { supabase, user } = await session();
  if (!user) return signInFirst();
  const { data, error } = await supabase.from("class_rooms").select(COLUMNS).order("created_at").limit(60);
  if (error) return failed("list", error);
  return json({ rooms: (data as Row[]).map((r) => toRoom(r, user.id)) });
}

/** Saves a class that was read at `version` (0: a new one). 409 with the current one when somebody saved meanwhile. */
export async function PUT(request: Request) {
  const refused = guardMutation(request, "class-rooms", { perMinute: 40, maxBytes: MAX_BYTES });
  if (refused) return refused;
  const { supabase, user } = await session();
  if (!user) return signInFirst();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const data = cleanClass(body?.data);
  const name = typeof body?.name === "string" ? stripTags(body.name).trim().slice(0, 80) : "";
  if (!body || !data || !name || typeof body.id !== "string" || !UUID_RE.test(body.id) || !Number.isInteger(body.version)) return json({ error: "Invalid class", code: "invalid" }, 400);
  const servants = Array.isArray(body.servants)
    ? [...new Set(body.servants.filter((e): e is string => typeof e === "string" && isPlausibleEmail(e)).map((e) => e.trim().toLowerCase()))].filter((e) => e !== user.email?.toLowerCase()).slice(0, 20)
    : [];

  const table = supabase.from("class_rooms");
  const { data: saved, error } =
    body.version === 0
      ? await table.insert({ id: body.id, name, servants, data }).select(COLUMNS).maybeSingle()
      : await table.update({ name, servants, data }).eq("id", body.id).eq("version", body.version as number).select(COLUMNS).maybeSingle();
  if (error && error.code !== "23505") return failed("save", error);
  if (saved) return json({ room: toRoom(saved as Row, user.id) });
  const { data: current, error: lost } = await supabase.from("class_rooms").select(COLUMNS).eq("id", body.id).maybeSingle();
  if (lost) return failed("read", lost);
  return current ? json({ error: "Changed meanwhile", code: "conflict", room: toRoom(current as Row, user.id) }, 409) : missing();
}

export async function DELETE(request: Request) {
  const refused = guardMutation(request, "class-rooms-delete", { perMinute: 10, maxBytes: 1_024 });
  if (refused) return refused;
  const { supabase, user } = await session();
  if (!user) return signInFirst();
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!UUID_RE.test(id)) return missing();
  const { data, error } = await supabase.from("class_rooms").delete().eq("id", id).eq("owner_id", user.id).select("id").maybeSingle();
  if (error) return failed("delete", error);
  return data ? json({ ok: true }) : missing();
}

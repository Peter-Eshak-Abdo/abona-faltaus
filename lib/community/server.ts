// lib/community/server.ts — SERVER ONLY. The community's tables are closed to the browser: the routes check who asks,
// then read and write with the service role.
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { notMigrated } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";

export const signInFirst = () => NextResponse.json({ error: "Sign in first", code: "signed_out" }, { status: 401 });

export async function member(): Promise<User | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
}

type DbError = { code?: string; message?: string } | null;
const RULES: Record<string, [status: number, error: string]> = {
  community_banned: [403, "This account may not write in the community for now"],
  community_limit: [429, "Too many posts for now"],
  community_closed: [404, "This post is not open"],
};

/** The answer for a database error: a rule of the tables, a missing migration, or a failure (details in the log only). */
export function refusal(error: DbError): NextResponse {
  const rule = Object.keys(RULES).find((r) => error?.message?.includes(r));
  if (rule) return NextResponse.json({ error: RULES[rule][1], code: rule }, { status: RULES[rule][0] });
  // 23503: the post was deleted meanwhile.
  if (error?.code === "23503") return NextResponse.json({ error: RULES.community_closed[1], code: "community_closed" }, { status: 404 });
  console.error("[community]", error?.code, error?.message);
  return NextResponse.json({ error: "The community is unavailable right now", code: notMigrated(error) ? "not_ready" : "failed" }, { status: 503 });
}

/** Runs a handler; a missing service key or a lost database is a 503, never an exception text. */
export async function safely(handler: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await handler();
  } catch (err) {
    console.error("[community]", err);
    const unset = err instanceof Error && err.message.includes("not configured");
    return NextResponse.json({ error: "The community is unavailable right now", code: unset ? "not_ready" : "failed" }, { status: 503 });
  }
}

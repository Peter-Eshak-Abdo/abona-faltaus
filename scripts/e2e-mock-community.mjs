// The community's tables for the local test server: the real migration on a Postgres in memory (PGlite), behind the few
// PostgREST calls the routes make. So the browser suite runs against the real limits, bans, reports and queries.
import { readFileSync } from "node:fs";

let ready;
async function open() {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);`);
  await db.exec(readFileSync(new URL("../supabase/migrations/20261229000000_community.sql", import.meta.url), "utf8"));
  return db;
}
const reply = (body, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const isCommunity = (url) => /\/rest\/v1\/(?:rpc\/)?community_/.test(url);

export async function communityTables(input, init, headers) {
  const db = await (ready ??= open());
  const url = new URL(input);
  const name = url.pathname.split("/").at(-1);
  if (!/^community_[a-z]+$/.test(name)) return reply({ code: "42P01", message: "no such table" }, 404);
  const method = init?.method ?? "GET";
  const body = init?.body ? JSON.parse(init.body) : {};
  const filters = [...url.searchParams].filter(([, v]) => v.startsWith("eq.")).map(([k, v]) => [k, v.slice(3)]);
  const where = filters.map(([k], i) => `${k} = $${i + 1}`).join(" AND ") || "true";
  const values = filters.map(([, v]) => v);
  try {
    if (url.pathname.includes("/rpc/")) {
      const keys = Object.keys(body);
      const { rows } = await db.query(`SELECT ${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) AS r`, Object.values(body));
      return reply(rows[0].r);
    }
    if (method === "POST") {
      if (body.user_id) await db.query("INSERT INTO auth.users VALUES ($1) ON CONFLICT DO NOTHING", [body.user_id]);
      const keys = Object.keys(body);
      const prefer = headers.get("prefer") ?? "";
      const conflict = prefer.includes("ignore-duplicates") ? "ON CONFLICT DO NOTHING" : prefer.includes("merge-duplicates") ? `ON CONFLICT (user_id) DO UPDATE SET ${keys.map((k) => `${k} = excluded.${k}`).join(", ")}` : "";
      await db.query(`INSERT INTO ${name} (${keys.join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")}) ${conflict}`, Object.values(body));
      return reply(null, 201);
    }
    if (method === "DELETE") {
      await db.query(`DELETE FROM ${name} WHERE ${where}`, values);
      return reply(null, 204);
    }
    return reply((await db.query(`SELECT * FROM ${name} WHERE ${where}`, values)).rows);
  } catch (e) {
    return reply({ code: e.code ?? "XX000", message: e.message, details: null, hint: null }, e.code === "23505" ? 409 : 400);
  }
}

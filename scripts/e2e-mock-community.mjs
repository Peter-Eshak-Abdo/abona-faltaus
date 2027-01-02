// The community's tables for the local test server: the real migration on a Postgres in memory (PGlite), behind the few
// PostgREST calls the routes make. So the browser suite runs against the real limits, bans, reports and queries.
import { openMinistry } from "./db/ministry-schema.mjs";

let ready;
const reply = (body, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const isCommunity = (url) => /\/rest\/v1\/(?:rpc\/)?community_/.test(url);

export async function communityTables(input, init, headers) {
  const db = await (ready ??= openMinistry());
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
    if (method === "PATCH") {
      const keys = Object.keys(body);
      const { rows } = await db.query(`UPDATE ${name} SET ${keys.map((k, i) => `${k} = $${values.length + i + 1}`).join(", ")} WHERE ${where} RETURNING *`, [...values, ...Object.values(body)]);
      return reply(/pgrst\.object/.test(headers.get("accept") ?? "") ? rows[0] : rows, rows[0] ? 200 : 406);
    }
    if (method === "DELETE") {
      await db.query(`DELETE FROM ${name} WHERE ${where}`, values);
      return reply(null, 204);
    }
    const order = /^id\.desc/.test(url.searchParams.get("order") ?? "") ? " ORDER BY id DESC" : "";
    const { rows } = await db.query(`SELECT * FROM ${name} WHERE ${where}${order}`, values);
    if (/pgrst\.object/.test(headers.get("accept") ?? "")) return rows[0] ? reply(rows[0]) : reply({ code: "PGRST116", message: "0 rows", details: "The result contains 0 rows" }, 406);
    return reply(rows);
  } catch (e) {
    return reply({ code: e.code ?? "XX000", message: e.message, details: null, hint: null }, e.code === "23505" ? 409 : 400);
  }
}

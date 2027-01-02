// Forms, Saraha, classes and lessons for the local test server: the real migrations and row level security on a Postgres in
// memory, behind the part of PostgREST that the routes use. What a stranger may not read here, they may not read there.
import { openMinistry } from "./db/ministry-schema.mjs";

const TABLES = /^(?:class_rooms|church_forms|church_form_responses|saraha_links|saraha_messages|lesson_notes)$/;
const CALLS = /^(?:get_public_church_form|get_public_saraha_link|get_public_saraha_answers|get_saraha_replies|send_saraha_message|block_saraha_sender|unblock_saraha_senders)$/;
const nameOf = (url) => new URL(url).pathname.split("/").at(-1);
export const isMinistry = (url) => /\/rest\/v1\//.test(url) && (TABLES.test(nameOf(url)) || CALLS.test(nameOf(url)));

let ready;
const word = (s) => {
  if (!/^[a-z_]+$/.test(s)) throw new Error(`column ${s}`);
  return s;
};
/** eq, gte, in, and the one `or` of the forms list. */
function filters(url, values) {
  const bind = (v) => `$${values.push(v)}`;
  const one = (column, test) => {
    const [, op, v] = /^(\w+)\.([\s\S]*)$/.exec(test);
    if (op === "eq") return `${word(column)}::text = ${bind(v)}`;
    if (op === "gte") return `${word(column)} >= ${bind(v)}::timestamptz`;
    if (op === "cs") return `${bind(v.replace(/^\{"?|"?\}$/g, ""))} = ANY(${word(column)})`;
    throw new Error(`filter ${op}`);
  };
  const parts = [];
  for (const [k, v] of url.searchParams) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
    if (k === "or") parts.push(`(${v.slice(1, -1).split(/,(?=\w+\.\w+\.)/).map((c) => one(c.split(".")[0], c.slice(c.indexOf(".") + 1))).join(" OR ")})`);
    else parts.push(one(k, v));
  }
  return parts.length ? ` WHERE ${parts.join(" AND ")}` : "";
}

export async function ministryTables(input, init, headers) {
  const db = await (ready ??= openMinistry());
  const url = new URL(input);
  const name = nameOf(input);
  const method = init?.method ?? "GET";
  const token = headers.get("authorization") ?? "";
  const who = /\.e2e$/.test(token) ? JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) : null;
  const body = init?.body ? JSON.parse(init.body) : {};
  const prefer = headers.get("prefer") ?? "";
  const columns = (url.searchParams.get("select") ?? "*").replace(/[^a-z_,*]/g, "") || "*";
  const values = [];
  const bind = (v) => `$${values.push(v)}`;
  const answer = (rows, status = 200, count) => new Response(method === "HEAD" || rows === null ? null : JSON.stringify(rows), { status, headers: { "Content-Type": "application/json", ...(count !== undefined && { "Content-Range": `*/${count}` }) } });
  try {
    return await db.transaction(async (tx) => {
      if (who) await tx.query("INSERT INTO auth.users VALUES ($1) ON CONFLICT DO NOTHING", [who.sub]);
      await tx.query("SELECT set_config('test.uid', $1, true), set_config('test.email', $2, true)", [who?.sub ?? "", who?.email ?? ""]);
      await tx.exec(`SET LOCAL ROLE ${who ? "authenticated" : "anon"}`);
      if (CALLS.test(name)) {
        const keys = Object.keys(body).map(word);
        const { rows } = await tx.query(`SELECT * FROM ${name}(${keys.map((k) => `${k} => ${bind(body[k])}`).join(", ")})`, values);
        return answer(rows.length === 1 && Object.keys(rows[0]).length === 1 && Object.keys(rows[0])[0] === name ? rows[0][name] : rows);
      }
      const back = prefer.includes("return=representation") ? ` RETURNING ${columns}` : "";
      let text;
      if (method === "POST") {
        const keys = Object.keys(body).map(word);
        const same = prefer.includes("merge-duplicates") ? ` ON CONFLICT (id) DO UPDATE SET ${keys.map((k) => `${k} = excluded.${k}`).join(", ")}` : "";
        text = `INSERT INTO ${name} (${keys.join(", ")}) VALUES (${keys.map((k) => bind(body[k])).join(", ")})${same}${back}`;
      } else if (method === "PATCH") text = `UPDATE ${name} SET ${Object.keys(body).map((k) => `${word(k)} = ${bind(body[k])}`).join(", ")}${filters(url, values)}${back}`;
      else if (method === "DELETE") text = `DELETE FROM ${name}${filters(url, values)}${back}`;
      else {
        const where = filters(url, values);
        if (prefer.includes("count=exact")) return answer([], 200, (await tx.query(`SELECT count(*)::int AS n FROM ${name}${where}`, values)).rows[0].n);
        const [by, way] = (url.searchParams.get("order") ?? "").split(".");
        text = `SELECT ${columns} FROM ${name}${where}${by ? ` ORDER BY ${word(by)} ${way === "desc" ? "DESC" : "ASC"}` : ""} LIMIT ${Number(url.searchParams.get("limit") ?? 1000)}`;
      }
      const { rows } = await tx.query(text, values);
      if (/pgrst\.object/.test(headers.get("accept") ?? "")) return rows[0] ? answer(rows[0]) : answer({ code: "PGRST116", message: "0 rows", details: "The result contains 0 rows" }, 406);
      return back || method === "GET" ? answer(rows, method === "POST" ? 201 : 200) : answer(null, method === "POST" ? 201 : 204);
    });
  } catch (e) {
    console.log(`[mock-ministry] ${method} ${name}: ${e.message}`);
    // PostgREST has its own codes for what it does not know.
    const code = { "42883": "PGRST202", "42P01": "PGRST205" }[e.code] ?? e.code;
    return answer({ code: code ?? "XX000", message: e.message, details: null, hint: null }, e.code === "23505" ? 409 : 400);
  }
}

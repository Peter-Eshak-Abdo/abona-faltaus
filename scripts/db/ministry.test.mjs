// The ministry tools migration on a real Postgres (PGlite, in memory): runs twice; a class is open to its servants only;
// answers of a form are marked by its managers only; blocked senders, public and private answers of Saraha; members hidden
// by a member; the log of the admin cannot be changed.
//   node --test scripts/db/ministry.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [OWNER, HELPER, STRANGER, ADMIN] = [1, 2, 3, 9].map(id);
const EMAIL = { [OWNER]: "owner@example.com", [HELPER]: "helper@example.com", [STRANGER]: "stranger@example.com" };
const sql = (name) => readFileSync(`supabase/migrations/${name}.sql`, "utf8");
let db;
const q = async (text, params) => (await db.query(text, params)).rows;
/** Runs as a signed-in account, or as a visitor (null), or as the site (role). */
async function as(who, text, params) {
  const role = who === null ? "anon" : who === "site" ? "service_role" : "authenticated";
  await db.query("SELECT set_config('test.uid', $1, false), set_config('test.email', $2, false)", [EMAIL[who] ? who : "", EMAIL[who] ?? ""]);
  await db.exec(`SET ROLE ${role}`);
  try {
    return await q(text, params);
  } finally {
    await db.exec("RESET ROLE");
  }
}
const value = async (...args) => Object.values((await as(...args))[0])[0];

before(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT jsonb_build_object('email', current_setting('test.email', true)) $$;
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    INSERT INTO auth.users SELECT ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid FROM generate_series(1, 9) n;`);
  await db.exec(sql("20260903_church_forms"));
  await db.exec(sql("20260901_saraha_schema"));
  const hardening = sql("20261214000000_production_hardening");
  await db.exec(hardening.slice(hardening.indexOf("-- 2. church_forms / church_form_responses"), hardening.indexOf("-- 4. quizzes")).replace(/-- -+\s*$/, ""));
  await db.exec(sql("20261218030000_offline_queue_idempotency"));
  await db.exec(sql("20261229000000_community"));
  // As somebody could have left it in the dashboard: open to all.
  await db.exec(`CREATE TABLE lesson_notes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, title text, note_content text);
    ALTER TABLE lesson_notes ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "anyone" ON lesson_notes FOR ALL USING (true) WITH CHECK (true);`);
  const ours = sql("20270102000000_ministry_tools");
  await db.exec(ours);
  await db.exec(ours); // idempotent
  await db.exec(`
    INSERT INTO church_forms (id, user_id, title, admin_collaborators) VALUES ('${id(50)}', '${OWNER}', 'رحلة', ARRAY['helper@example.com']);
    INSERT INTO saraha_links (id, user_id, slug) VALUES ('${id(60)}', '${OWNER}', 'youth');`);
});
after(() => db.close());

test("a class: its owner and the servants the owner named, nobody else", async () => {
  const [room] = await as(OWNER, "INSERT INTO class_rooms (name, servants) VALUES ('ابتدائي', ARRAY['helper@example.com']) RETURNING id, version, owner_id");
  assert.deepEqual([room.version, room.owner_id], [1, OWNER]);
  assert.equal((await as(HELPER, "SELECT id FROM class_rooms")).length, 1);
  assert.equal((await as(STRANGER, "SELECT id FROM class_rooms")).length, 0);
  await assert.rejects(as(null, "SELECT id FROM class_rooms"), /permission denied/);
  await assert.rejects(as(STRANGER, `INSERT INTO class_rooms (owner_id, name) VALUES ('${OWNER}', 'x')`), /permission denied/);

  // The helper writes the register, and cannot rename the class or let others in.
  const [saved] = await as(HELPER, "UPDATE class_rooms SET data = '{\"members\":[1]}', name = 'غيره', servants = ARRAY['stranger@example.com'] WHERE version = 1 RETURNING name, servants, version");
  assert.deepEqual(saved, { name: "ابتدائي", servants: ["helper@example.com"], version: 2 });
  // Somebody who read version 1 writes over nothing.
  assert.equal((await as(OWNER, "UPDATE class_rooms SET data = '{}' WHERE version = 1 RETURNING id")).length, 0);
  assert.equal((await as(STRANGER, "UPDATE class_rooms SET data = '{}' RETURNING id")).length, 0);
  assert.equal((await as(HELPER, "DELETE FROM class_rooms RETURNING id")).length, 0);
  await as(OWNER, "UPDATE class_rooms SET servants = '{}'");
  assert.equal((await as(HELPER, "SELECT id FROM class_rooms")).length, 0);
  assert.equal((await as(OWNER, "DELETE FROM class_rooms RETURNING id")).length, 1);
});

test("answers of a form: a visitor sends, the managers mark and delete", async () => {
  await as(null, `INSERT INTO church_form_responses (id, form_id, responses, status, note) VALUES ('${id(51)}', '${id(50)}', '{"a":"b"}', 'accepted', 'مقبول')`);
  assert.deepEqual(await q("SELECT status, note FROM church_form_responses"), [{ status: "new", note: null }]);
  const mark = "UPDATE church_form_responses SET status = 'accepted', note = 'دفع' RETURNING id";
  assert.equal((await as(STRANGER, mark)).length, 0);
  assert.equal((await as(HELPER, mark)).length, 1);
  await assert.rejects(as(OWNER, "UPDATE church_form_responses SET responses = '{}'"), /permission denied/);
  await assert.rejects(as(OWNER, "UPDATE church_form_responses SET status = 'x'"), /church_form_responses_status/);
  assert.equal((await as(STRANGER, "DELETE FROM church_form_responses RETURNING id")).length, 0);
  assert.equal((await as(OWNER, "DELETE FROM church_form_responses RETURNING id")).length, 1);
});

test("saraha: answers in public and in private, and a blocked sender", async () => {
  const send = (key, text, name = null, sender = "k1") => value(null, "SELECT send_saraha_message($1, $2, $3, $4, $5)", [id(60), text, key, name, sender]);
  assert.equal(await send(id(61), "سؤال أول", "مينا"), true);
  assert.equal(await send(id(62), "سؤال تاني"), true);
  // The form of the call before this migration still works.
  assert.equal(await value(null, `SELECT send_saraha_message(p_link_id => '${id(60)}', p_content => 'قديم', p_id => '${id(63)}')`), true);

  assert.equal((await as(OWNER, "SELECT id, sender_name FROM saraha_messages")).length, 3);
  await assert.rejects(as(OWNER, "SELECT sender_key FROM saraha_messages"), /permission denied/);
  await assert.rejects(as(OWNER, "UPDATE saraha_messages SET content = 'x'"), /permission denied/);
  await as(OWNER, `UPDATE saraha_messages SET reply_text = 'رد خاص', replied_at = now() WHERE id = '${id(61)}'`);
  await as(OWNER, `UPDATE saraha_messages SET reply_text = 'رد علني', replied_at = now(), is_public = true WHERE id = '${id(62)}'`);
  assert.deepEqual((await as(null, "SELECT * FROM get_public_saraha_answers('youth')")).map((r) => r.reply_text), ["رد علني"]);
  assert.deepEqual((await as(null, "SELECT reply_text FROM get_saraha_replies($1)", [[id(61), id(63)]])).map((r) => r.reply_text), ["رد خاص"]);

  assert.equal(await value(STRANGER, "SELECT block_saraha_sender($1)", [id(61)]), false);
  assert.equal(await value(OWNER, "SELECT block_saraha_sender($1)", [id(61)]), true);
  assert.equal(await send(id(64), "بعد الحظر"), true); // not told
  assert.equal(await send(id(65), "شخص تاني", null, "k2"), true);
  const ids = (await q("SELECT id FROM saraha_messages")).map((r) => r.id);
  assert.deepEqual([ids.includes(id(64)), ids.includes(id(65))], [false, true]);
  assert.equal(await value(OWNER, "SELECT unblock_saraha_senders()"), 1);
  await assert.rejects(as(null, "SELECT block_saraha_sender($1)", [id(61)]), /permission denied/);
});

test("community: a member hides another; the log is only added to", async () => {
  const post = (await q(`INSERT INTO community_posts (user_id, kind, title, body, status) VALUES ('${HELPER}', 'discussion', 'عنوان', 'نص المشاركة كاملًا', 'approved') RETURNING id`))[0].id;
  const feed = (who) => value("site", "SELECT community_feed($1)", [who]);
  assert.equal((await feed(OWNER)).total, 1);
  assert.equal(await value("site", "SELECT community_mute($1, 'post', $2)", [OWNER, post]), true);
  assert.deepEqual([(await feed(OWNER)).total, (await feed(OWNER)).muted, (await feed(STRANGER)).total], [0, 1, 1]);
  assert.equal(await value("site", "SELECT community_mute($1, 'post', $2)", [HELPER, post]), true);
  assert.equal((await feed(HELPER)).total, 1); // one's own stays
  await assert.rejects(as(OWNER, "SELECT community_mute($1, 'post', $2)", [STRANGER, post]), /permission denied/);

  await as("site", "INSERT INTO community_audit (admin_id, action, target, target_id) VALUES ($1, 'approved', 'post', $2)", [ADMIN, post]);
  await assert.rejects(as("site", "DELETE FROM community_audit"), /permission denied/);
  await assert.rejects(as("site", "UPDATE community_audit SET action = 'rejected'"), /permission denied/);
  await assert.rejects(as(OWNER, "SELECT * FROM community_audit"), /permission denied/);
});

test("lesson notes: each account its own, whatever rules the table had", async () => {
  const [note] = await as(OWNER, `INSERT INTO lesson_notes (user_id, title) VALUES ('${OWNER}', 'السامري الصالح') RETURNING id`);
  await as(OWNER, "UPDATE lesson_notes SET note_content = 'x' WHERE id = $1", [note.id]);
  assert.equal((await as(OWNER, "SELECT note_content FROM lesson_notes"))[0].note_content, "x");
  assert.equal((await as(STRANGER, "SELECT id FROM lesson_notes")).length, 0);
  await assert.rejects(as(STRANGER, `INSERT INTO lesson_notes (user_id, title) VALUES ('${OWNER}', 'x')`), /row-level security/);
  await assert.rejects(as(null, "SELECT id FROM lesson_notes"), /permission denied/);
});

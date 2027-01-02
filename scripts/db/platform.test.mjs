// The platform tools migration on a real Postgres (PGlite, in memory): runs twice; timings are public to read only;
// feedback is closed to browsers; a reviewed quiz result is saved whole or not at all and its history cannot be changed.
//   node --test scripts/db/platform.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [QUIZ, A, B] = [10, 11, 12].map(id);
let db;
const q = async (text, params) => (await db.query(text, params)).rows;
async function as(role, text, params) {
  await db.exec(`SET ROLE ${role}`);
  try {
    return await q(text, params);
  } finally {
    await db.exec("RESET ROLE");
  }
}
const apply = ({ last = 0, answers = 3, scores = [{ group_id: A, score: 500 }, { group_id: B, score: 900 }], accepted = { 0: [1, 2] } } = {}, role = "service_role") =>
  as(role, "SELECT public.apply_quiz_review($1, $2, $3, '{\"questions\":{}}', $4, $5, 'خطأ في السؤال', $6)", [QUIZ, last, answers, JSON.stringify(scores), JSON.stringify(accepted), id(1)]);

before(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    CREATE TABLE quizzes (id uuid PRIMARY KEY);
    CREATE TABLE quiz_groups (id uuid PRIMARY KEY, quiz_id uuid REFERENCES quizzes ON DELETE CASCADE, group_name text, score integer DEFAULT 0);
    CREATE TABLE quiz_responses (id serial PRIMARY KEY, quiz_id uuid REFERENCES quizzes ON DELETE CASCADE, group_id uuid, question_index int, choice_index int, is_correct boolean);
    INSERT INTO auth.users VALUES ('${id(1)}');
    INSERT INTO quizzes VALUES ('${QUIZ}');
    INSERT INTO quiz_groups VALUES ('${A}', '${QUIZ}', 'مار جرجس', 900), ('${B}', '${QUIZ}', 'مار مينا', 0);
    INSERT INTO quiz_responses (quiz_id, group_id, question_index, choice_index, is_correct) VALUES ('${QUIZ}', '${A}', 0, 0, true), ('${QUIZ}', '${B}', 0, 2, false), ('${QUIZ}', '${B}', 1, 3, true);`);
  const sql = readFileSync(new URL("../../supabase/migrations/20270103000000_platform_tools.sql", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  await db.exec(sql);
  await db.exec(sql); // idempotent
});
after(() => db.close());

test("hymn timings: everybody reads, only the server writes", async () => {
  await as("service_role", "INSERT INTO hymn_timings (hymn_id, timing, updated_by) VALUES ('tenen', '{\"level\":\"row\"}', $1)", [id(1)]);
  assert.equal((await as("anon", "SELECT hymn_id, timing FROM hymn_timings")).length, 1);
  await assert.rejects(as("anon", "SELECT updated_by FROM hymn_timings"), /permission denied/);
  await assert.rejects(as("authenticated", "UPDATE hymn_timings SET timing = '{}'"), /permission denied/);
});

test("feedback: closed to browsers, a picture must be a picture", async () => {
  const add = (role, shot) => as(role, "INSERT INTO site_feedback (id, category, message, screenshot) VALUES (gen_random_uuid(), 'bug', 'الزر لا يعمل', $1)", [shot]);
  await assert.rejects(add("anon", null), /permission denied/);
  await assert.rejects(as("authenticated", "SELECT * FROM site_feedback"), /permission denied/);
  await add("service_role", "data:image/jpeg;base64,/9j/4AAQ");
  await assert.rejects(add("service_role", "data:text/html;base64,PGI+"), /check constraint/);
});

test("a reviewed result: all teams, the marks and the revision together, or nothing", async () => {
  await assert.rejects(apply({}, "authenticated"), /permission denied/);
  await assert.rejects(apply({ last: 1 }), /changed_meanwhile/);
  await assert.rejects(apply({ answers: 2 }), /changed_meanwhile/);
  await assert.rejects(apply({ scores: [{ group_id: A, score: 1 }] }), /changed_meanwhile/);
  assert.deepEqual(await q("SELECT score FROM quiz_groups ORDER BY id"), [{ score: 900 }, { score: 0 }]);
  assert.equal(Object.values((await apply())[0])[0], 1);
  assert.deepEqual(await q("SELECT score FROM quiz_groups ORDER BY id"), [{ score: 500 }, { score: 900 }]);
  assert.deepEqual((await q("SELECT is_correct FROM quiz_responses ORDER BY id")).map((r) => r.is_correct), [false, true, true]);
  const [rev] = await as("service_role", "SELECT revision, before, note, created_by FROM quiz_score_revisions");
  assert.deepEqual([rev.revision, rev.before.map((x) => x.score), rev.note, rev.created_by], [1, [900, 0], "خطأ في السؤال", id(1)]);
  assert.equal(Object.values((await apply({ last: 1 }))[0])[0], 2);
});

test("the history cannot be changed, and goes with its quiz only", async () => {
  await assert.rejects(as("service_role", "UPDATE quiz_score_revisions SET note = 'x'"), /permission denied/);
  await assert.rejects(q("UPDATE quiz_score_revisions SET note = 'x'"), /revision_is_final/);
  await assert.rejects(q("DELETE FROM quiz_score_revisions"), /revision_is_final/);
  await q("DELETE FROM auth.users");
  assert.equal((await q("SELECT count(*)::int AS n FROM quiz_score_revisions WHERE created_by IS NULL"))[0].n, 2);
  await q("DELETE FROM quizzes");
  assert.equal((await q("SELECT count(*)::int AS n FROM quiz_score_revisions"))[0].n, 0);
});

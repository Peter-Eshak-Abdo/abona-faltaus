// The reviews migration on a real Postgres (PGlite, in memory): runs twice, one review per account, and every row-level
// rule: who may read, write, change and delete what. Run by Jest (__tests__/lib/reviews-db.test.ts) or on its own:
//   node --test scripts/db/reviews.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const OLD = "00000000-0000-4000-8000-00000000000c";
let db;

async function as(role, user, sql) {
  await db.exec(`SET ROLE ${role}; SELECT set_config('request.jwt.claim.sub', '${user ?? ""}', false)`);
  try {
    const r = await db.query(sql);
    return { rows: r.rows, affected: r.affectedRows ?? 0 };
  } finally {
    await db.exec("RESET ROLE");
  }
}

before(async () => {
  db = new PGlite();
  // What Supabase provides, including its default grants on new tables.
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA auth, public TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    CREATE TABLE public.feedback (id uuid DEFAULT gen_random_uuid(), user_id uuid, feedback_text text, rating int, is_public boolean, admin_reply text, created_at timestamptz DEFAULT now());
    INSERT INTO auth.users VALUES ('${A}', 'a@example.com', '{}'), ('${B}', 'b@example.com', '{}'), ('${OLD}', 'c@example.com', '{"full_name":"مينا"}');
    INSERT INTO public.feedback (user_id, feedback_text, rating, is_public, created_at) VALUES
      ('${OLD}', 'الأحدث', 9, true, now()), ('${OLD}', 'الأقدم', 2, true, now() - interval '1 day'), ('${A}', 'رسالة خاصة', 3, false, now());`);
  const sql = readFileSync("supabase/migrations/20261218020000_reviews.sql", "utf8");
  await db.exec(sql);
  await db.exec(sql); // idempotent
});
after(() => db.close());

test("old public reviews are copied once, marks halved; private messages stay private", async () => {
  const { rows } = await as("authenticated", A, "SELECT rating, comment, display_name FROM reviews");
  assert.deepEqual(rows, [{ rating: 5, comment: "الأحدث", display_name: "مينا" }]);
});

test("a member writes, changes and has exactly one review", async () => {
  await as("authenticated", A, `INSERT INTO reviews (user_id, rating, comment) VALUES ('${A}', 4, 'نافع جدًا')`);
  await assert.rejects(as("authenticated", A, `INSERT INTO reviews (user_id, rating, comment) VALUES ('${A}', 1, 'ثانية')`), /reviews_one_per_user/);
  assert.equal((await as("authenticated", A, `UPDATE reviews SET rating = 5 WHERE user_id = '${A}'`)).affected, 1);
  await assert.rejects(as("authenticated", A, `UPDATE reviews SET rating = 6 WHERE user_id = '${A}'`), /reviews_rating_range/);
  await assert.rejects(as("authenticated", A, `UPDATE reviews SET avatar_url = 'javascript:alert(1)' WHERE user_id = '${A}'`), /reviews_avatar_https/);
});

test("nobody touches another member's review, the status or the team's reply", async () => {
  assert.equal((await as("authenticated", B, `UPDATE reviews SET rating = 1 WHERE user_id = '${A}'`)).affected, 0);
  assert.equal((await as("authenticated", B, `DELETE FROM reviews WHERE user_id = '${A}'`)).affected, 0);
  for (const set of ["admin_reply = 'x'", "status = 'approved'", `user_id = '${B}'`, "created_at = now()"])
    await assert.rejects(as("authenticated", A, `UPDATE reviews SET ${set} WHERE user_id = '${A}'`), /permission denied/);
  // Writing under another name stores it under one's own.
  const { rows } = await as("authenticated", B, `INSERT INTO reviews (user_id, rating, comment) VALUES ('${OLD}', 2, 'باسم غيري') RETURNING user_id`);
  assert.equal(rows[0].user_id, B);
});

test("visitors get the summary only, without ids; hidden reviews disappear for all but the author", async () => {
  for (const sql of ["SELECT * FROM reviews", `INSERT INTO reviews (user_id, rating, comment) VALUES ('${A}', 1, 'spam')`, "DELETE FROM reviews"])
    await assert.rejects(as("anon", null, sql), /permission denied/);
  await db.exec(`UPDATE reviews SET status = 'hidden' WHERE user_id = '${B}'`);
  assert.equal((await as("authenticated", A, "SELECT id FROM reviews")).rows.length, 2);
  assert.equal((await as("authenticated", B, "SELECT id FROM reviews")).rows.length, 3);
  const summary = (await as("anon", null, "SELECT review_summary(3) AS s")).rows[0].s;
  assert.deepEqual([summary.total, summary.average, summary.stars], [2, 5, [0, 0, 0, 0, 2]]);
  assert.deepEqual(Object.keys(summary.recent[0]).sort(), ["avatar_url", "comment", "display_name", "id", "rating", "updated_at"]);
});

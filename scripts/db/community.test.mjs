// The community migration on a real Postgres (PGlite, in memory): runs twice; the browser's roles get nothing; limits,
// bans and the three-report rule hold; the feed names nobody who asked not to be named.
//   node --test scripts/db/community.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [A, B, C, D, ADMIN] = [1, 2, 3, 4, 9].map(id);
let db;
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => Object.values((await q(sql, params))[0])[0];
const post = (user, { status = "approved", anonymous = false, title = "عنوان", kind = "discussion", flags = "{}" } = {}) =>
  one("INSERT INTO community_posts (user_id, kind, title, body, anonymous, display_name, status, flags) VALUES ($1,$2,$3,'نص المشاركة كاملًا',$4,'مينا',$5,$6) RETURNING id", [user, kind, title, anonymous, status, flags]);
const comment = (user, postId, status = "approved") => one("INSERT INTO community_comments (post_id, user_id, body, display_name, status) VALUES ($1,$2,'تعليق','مريم',$3) RETURNING id", [postId, user, status]);

before(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    INSERT INTO auth.users SELECT ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid FROM generate_series(1, 9) n;`);
  const sql = readFileSync("supabase/migrations/20261229000000_community.sql", "utf8");
  await db.exec(sql);
  await db.exec(sql); // idempotent
});
beforeEach(() => db.exec("DELETE FROM community_posts; DELETE FROM community_bans"));
after(() => db.close());

test("the browser's roles can neither read, write nor call anything", async () => {
  for (const role of ["anon", "authenticated"])
    for (const sql of [
      "SELECT * FROM community_posts", "SELECT * FROM community_comments", "SELECT * FROM community_prayers", "SELECT * FROM community_reports", "SELECT * FROM community_bans",
      `INSERT INTO community_posts (user_id, kind, title, body) VALUES ('${A}', 'prayer', 'عنوان', 'نص طويل كفاية')`,
      `SELECT community_feed('${A}')`, `SELECT community_thread('${A}', '${A}')`, "SELECT community_queue()", `SELECT community_moderate('post', '${A}', 'approved', '${A}')`,
    ]) {
      await db.exec(`SET ROLE ${role}`);
      await assert.rejects(db.query(sql), /permission denied/, `${role}: ${sql}`);
      await db.exec("RESET ROLE");
    }
  await db.exec("SET ROLE service_role");
  assert.deepEqual(await one("SELECT community_feed($1)", [A]), { posts: [], total: 0 });
  await db.exec("RESET ROLE");
});

test("the feed: approved posts and one's own; an anonymous author stays anonymous, also in the comments", async () => {
  const open = await post(A, { anonymous: true, kind: "prayer" });
  await post(B, { status: "pending", title: "في الانتظار" });
  await comment(A, open);
  await comment(C, open);
  const forC = await one("SELECT community_feed($1)", [C]);
  assert.equal(forC.total, 1);
  assert.deepEqual([forC.posts[0].name, forC.posts[0].mine, forC.posts[0].comments], [null, false, 2]);
  assert.doesNotMatch(JSON.stringify(forC), new RegExp(A));
  assert.equal((await one("SELECT community_feed($1)", [B])).total, 2);
  assert.equal((await one("SELECT community_feed($1, 'reflection')", [C])).total, 0);
  const thread = await one("SELECT community_thread($1, $2)", [C, open]);
  assert.deepEqual(thread.map((c) => [c.name, c.author, c.mine]), [[null, true, false], ["مريم", false, true]]);
  assert.doesNotMatch(JSON.stringify(thread), new RegExp(`${A}|${C}`));
});

test("comments of a post that is not public are shown to its author only; hidden ones to theirs", async () => {
  const p = await post(A);
  await comment(B, p, "pending");
  assert.equal((await one("SELECT community_thread($1, $2)", [C, p])).length, 0);
  assert.equal((await one("SELECT community_thread($1, $2)", [B, p])).length, 1);
  await comment(C, p);
  await q("UPDATE community_posts SET status = 'rejected' WHERE id = $1", [p]);
  assert.equal((await one("SELECT community_thread($1, $2)", [B, p])).length, 0);
  assert.equal((await one("SELECT community_thread($1, $2)", [A, p])).length, 1);
  await assert.rejects(comment(B, p), /community_closed/);
});

test("five posts a day, twenty comments an hour, and nothing from a banned account", async () => {
  let p;
  for (let i = 0; i < 5; i++) p = await post(A);
  await assert.rejects(post(A), /community_limit/);
  for (let i = 0; i < 20; i++) await comment(B, p);
  await assert.rejects(comment(B, p), /community_limit/);
  await q("INSERT INTO community_bans (user_id, until) VALUES ($1, now() + interval '1 day'), ($2, now() - interval '1 day')", [C, D]);
  await assert.rejects(post(C), /community_banned/);
  await assert.rejects(comment(C, p), /community_banned/);
  await post(D); // the ban is over
});

test("three members' reports hide a post until the admin decides; one member counts once", async () => {
  const p = await post(A);
  const report = (user) => q("INSERT INTO community_reports (post_id, user_id, reason) VALUES ($1, $2, 'abuse')", [p, user]);
  const status = () => one("SELECT status FROM community_posts WHERE id = $1", [p]);
  await report(B);
  await assert.rejects(report(B), /duplicate key/);
  await report(C);
  assert.equal(await status(), "approved");
  const reported = await one("SELECT community_queue('reported')");
  assert.deepEqual([reported.length, reported[0].reports.length, reported[0].reports[0].reason], [1, 2, "abuse"]);
  await report(D);
  assert.equal(await status(), "pending");
  assert.equal(await one("SELECT community_moderate('post', $1, 'approved', $2)", [p, ADMIN]), A);
  assert.equal(await status(), "approved");
  assert.deepEqual(await one("SELECT community_queue('reported')"), []);
  // Settled reports do not count again.
  await report(id(5));
  assert.equal(await status(), "approved");
});

test("the queue puts a cry for help first and tells who the author is; a reason reaches the author only", async () => {
  await post(A, { status: "pending", title: "الأقدم" });
  const urgent = await post(B, { status: "pending", title: "عاجل", flags: "{crisis}" });
  const queue = await one("SELECT community_queue('pending')");
  assert.deepEqual(queue.map((i) => i.title), ["عاجل", "الأقدم"]);
  assert.equal(queue[0].user_id, B);
  await q("SELECT community_moderate('post', $1, 'rejected', $2, 'سبب')", [urgent, ADMIN]);
  assert.equal((await one("SELECT community_feed($1)", [B])).posts[0].note, "سبب");
  assert.equal((await one("SELECT community_feed($1)", [C])).total, 0);
  assert.equal((await one("SELECT community_queue('rejected')"))[0].rejected, 1);
});

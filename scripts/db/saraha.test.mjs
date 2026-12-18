// The offline-queue migration on a real Postgres (PGlite, in memory): a question sent twice is stored once.
//   node --test scripts/db/saraha.test.mjs   (Jest runs it through __tests__/lib/reviews-db.test.ts)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const LINK = "00000000-0000-4000-8000-0000000000b1";
const OWNER = "00000000-0000-4000-8000-0000000000a1";
const KEY = "00000000-0000-4000-8000-0000000000f1";
let db;
const migration = (name) => readFileSync(`supabase/migrations/${name}.sql`, "utf8");
const count = async () => (await db.query("SELECT count(*)::int AS n FROM saraha_messages")).rows[0].n;
const ask = async (args) => {
  await db.exec("SET ROLE anon");
  try {
    return (await db.query(`SELECT send_saraha_message(${args}) AS ok`)).rows[0].ok;
  } finally {
    await db.exec("RESET ROLE");
  }
};

before(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE TABLE saraha_links (id uuid PRIMARY KEY, user_id uuid, is_active boolean);
    CREATE TABLE saraha_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), link_id uuid, servant_id uuid, content text, is_read boolean, created_at timestamptz DEFAULT now());
    ALTER TABLE saraha_messages ENABLE ROW LEVEL SECURITY;
    INSERT INTO saraha_links VALUES ('${LINK}', '${OWNER}', true);`);
  const before = /CREATE OR REPLACE FUNCTION public\.send_saraha_message[\s\S]*?END \$\$;/.exec(migration("20261214000000_production_hardening"))[0];
  await db.exec(before);
  await db.exec(migration("20261218030000_offline_queue_idempotency"));
  await db.exec(migration("20261218030000_offline_queue_idempotency")); // idempotent
});
after(() => db.close());

test("the same key is stored once, also for calls in the old form", async () => {
  assert.equal(await ask(`'${LINK}', 'سؤال', '${KEY}'`), true);
  assert.equal(await ask(`'${LINK}', 'سؤال', '${KEY}'`), true);
  assert.equal(await count(), 1);
  assert.equal(await ask(`p_link_id => '${LINK}', p_content => 'سؤال آخر'`), true);
  assert.equal(await count(), 2);
});

test("a closed link gets nothing, and visitors cannot read messages", async () => {
  assert.equal(await ask(`'${OWNER}', 'سؤال', NULL`), false);
  await db.exec("SET ROLE anon");
  await assert.rejects(db.query("SELECT * FROM saraha_messages"), /permission denied/);
  await db.exec("RESET ROLE");
});

// The real migrations behind the forms, Saraha, classes and lessons, on a Postgres in memory with Supabase's roles.
// Used by scripts/db/ministry.test.mjs and by the browser suite's server (scripts/e2e-mock-ministry.mjs).
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const sql = (name) => readFileSync(new URL(`../../supabase/migrations/${name}.sql`, import.meta.url), "utf8").replaceAll("\r\n", "\n");

export async function openMinistry() {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT jsonb_build_object('email', current_setting('test.email', true)) $$;
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;`);
  await db.exec(sql("20260903_church_forms"));
  await db.exec(sql("20260901_saraha_schema"));
  const hardening = sql("20261214000000_production_hardening");
  await db.exec(hardening.slice(hardening.indexOf("-- 2. church_forms / church_form_responses"), hardening.indexOf("-- 4. quizzes")).replace(/-- -+\s*$/, ""));
  await db.exec(sql("20261218030000_offline_queue_idempotency"));
  await db.exec(sql("20261229000000_community"));
  // As somebody could have left it in the dashboard: open to all.
  await db.exec(`CREATE TABLE lesson_notes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, title text, note_content text, generated_content text, requirements jsonb,
      options jsonb, extra_sources jsonb, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
    ALTER TABLE lesson_notes ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "anyone" ON lesson_notes FOR ALL USING (true) WITH CHECK (true);`);
  if (process.env.E2E_OLD_TABLES) return db; // a site whose owner has not run the newest migration yet
  const ours = sql("20270102000000_ministry_tools");
  await db.exec(ours);
  await db.exec(ours); // idempotent
  return db;
}

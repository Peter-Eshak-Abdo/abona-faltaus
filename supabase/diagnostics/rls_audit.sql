-- =============================================================================
-- READ-ONLY diagnostics: run in Supabase SQL Editor and review the output.
-- Nothing in this file modifies data or schema.
-- =============================================================================

-- 1) Tables in `public` WITHOUT row level security  (any row here is publicly readable/writable
--    through the anon key if the role has grants — Supabase grants anon/authenticated by default!)
select c.relname as table_name, c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relrowsecurity, c.relname;

-- 2) Every policy, flagging dangerous ones: write commands (or ALL) that are unconditional.
select tablename, policyname, cmd, roles, qual as using_expr, with_check,
       case
         when cmd in ('INSERT','UPDATE','DELETE','ALL')
              and (coalesce(qual,'true') = 'true' or coalesce(with_check,'true') = 'true')
              and roles && array['anon','public']::name[]
         then '⚠ anon can write unconditionally'
         when cmd in ('UPDATE','DELETE','ALL') and coalesce(qual,'true') = 'true'
         then '⚠ unconditional update/delete'
         else ''
       end as flag
from pg_policies
where schemaname = 'public'
order by flag desc, tablename, cmd;

-- 3) Table privileges granted to the API roles (should be minimal for sensitive tables).
select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon','authenticated')
group by table_name, grantee
order by table_name, grantee;

-- 4) SECURITY DEFINER functions (run with owner rights; must validate their own inputs).
select p.proname, pg_get_function_identity_arguments(p.oid) as args
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef;

-- 5) Columns the app expects on `feedback` (code reads/writes all of these).
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'feedback'
order by ordinal_position;
-- Expected: id, user_id, name, email, feedback_text, rating, is_public, admin_reply, replied_at, created_at
-- If `name` is missing (the API then logs "column feedback.name does not exist"), add it:
--   alter table public.feedback add column if not exists name text;

-- 6) Duplicate / empty Bible rows (see docs/BIBLE_SUPABASE_GUIDE.md "Known data quirks").
select book_name, chapter_number, verse_number, count(*), array_agg(id order by id) as ids
from public.bible_verses
group by 1,2,3
having count(*) > 1;

select id, book_name, chapter_number, verse_number
from public.bible_verses
where coalesce(btrim(plain_text),'') = '' or coalesce(btrim(vocalized_text),'') = '';

-- =============================================================================
-- Abouna Faltaous — Bible dataset: read-only public access, indexes, search RPC
-- =============================================================================
-- Idempotent: safe to run more than once.
-- Run in: Supabase Dashboard → SQL Editor (as the `postgres` role), or with
--   `supabase db push` if you use the Supabase CLI.
--
-- Table shape (verified against the real export `bible_verses_rows.csv`):
--   id              integer / bigint   PK, 1..35797
--   book_name       text               e.g. '01-Genesis', '47-Matthew'  (76 distinct)
--   chapter_number  integer
--   verse_number    integer
--   vocalized_text  text               Arabic WITH tashkeel
--   plain_text      text               Arabic WITHOUT tashkeel
--   fts_vector      tsvector           pre-computed full-text vector (arabic config)
--
-- What this migration does
--   1. Turns Row Level Security ON for public.bible_verses.
--   2. Grants anon + authenticated SELECT only (no INSERT/UPDATE/DELETE/TRUNCATE).
--   3. Adds indexes for chapter lookups, FTS, and substring search.
--   4. (Re)creates public.search_bible_verses(): diacritic/hamza-insensitive,
--      LIKE-wildcard-safe, hard-capped page size.
--
-- What it deliberately does NOT do
--   * It does not add a UNIQUE(book_name, chapter_number, verse_number) constraint:
--     the current data has 2 duplicate keys (Matthew 12:3 → ids 28184/28230 and
--     Matthew 12:4 → ids 28185/28231) and 1 empty row (id 18708, Wisdom 13:19).
--     See the commented clean-up block at the bottom; review it manually first.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 0. Extensions (Supabase installs them into the `extensions` schema)
-- ---------------------------------------------------------------------------
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- 1. Row Level Security: public READ-ONLY
-- ---------------------------------------------------------------------------
alter table public.bible_verses enable row level security;

drop policy if exists "bible_verses_public_read" on public.bible_verses;
create policy "bible_verses_public_read"
  on public.bible_verses
  for select
  to anon, authenticated
  using (true);

-- Belt and braces: even if someone later adds a permissive policy by mistake,
-- the API roles have no write privilege on the table.
revoke insert, update, delete, truncate, references, trigger
  on public.bible_verses from anon, authenticated;
grant select on public.bible_verses to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Arabic normalisation helper (immutable → usable in an index)
--    - strips tashkeel (U+064B–U+0652), superscript alef (U+0670), tatweel (U+0640)
--    - أ إ آ ٱ → ا     ى → ي     ة → ه
-- ---------------------------------------------------------------------------
create or replace function public.bible_normalize(input text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(
    translate(
      regexp_replace(coalesce(input, ''), '[ً-ْٰـ]', '', 'g'),
      'أإآٱىة',
      'اااايه'
    )
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Indexes
-- ---------------------------------------------------------------------------
-- Chapter / verse lookups (`where book_name = ? and chapter_number = ?`).
create index if not exists bible_verses_book_chapter_verse_idx
  on public.bible_verses (book_name, chapter_number, verse_number);

-- Full-text search over the pre-computed tsvector (only if the column really is a tsvector).
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'bible_verses'
      and column_name = 'fts_vector'
      and udt_name = 'tsvector'
  ) then
    execute 'create index if not exists bible_verses_fts_idx on public.bible_verses using gin (fts_vector)';
  end if;
end
$$;

-- Substring search on the normalised plain text (powers search_bible_verses).
create index if not exists bible_verses_plain_trgm_idx
  on public.bible_verses
  using gin (public.bible_normalize(plain_text) extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 4. Search RPC
-- ---------------------------------------------------------------------------
-- Recreated (not just replaced) because an older version with a different
-- return type may exist.
drop function if exists public.search_bible_verses(text, integer, integer);

create function public.search_bible_verses(
  search_query text,
  match_limit  integer default 30,
  match_offset integer default 0
)
returns table (
  id             bigint,
  book_name      text,
  chapter_number integer,
  verse_number   integer,
  vocalized_text text,
  plain_text     text
)
language sql
stable
security invoker                 -- RLS of the caller applies
set search_path = public, extensions
as $$
  with q as (
    select
      -- escape LIKE wildcards so '%' and '_' typed by a user are literal
      replace(replace(replace(public.bible_normalize(trim(search_query)), '\', '\\'), '%', '\%'), '_', '\_') as needle
  )
  select
    v.id::bigint,
    v.book_name::text,
    v.chapter_number::integer,
    v.verse_number::integer,
    v.vocalized_text::text,
    v.plain_text::text
  from public.bible_verses v, q
  where length(q.needle) >= 2
    and public.bible_normalize(v.plain_text) like '%' || q.needle || '%' escape '\'
  order by v.id
  limit  least(greatest(coalesce(match_limit, 30), 1), 100)
  offset greatest(coalesce(match_offset, 0), 0);
$$;

revoke all on function public.search_bible_verses(text, integer, integer) from public;
grant execute on function public.search_bible_verses(text, integer, integer) to anon, authenticated;

commit;

-- =============================================================================
-- OPTIONAL data clean-up — REVIEW BEFORE RUNNING (kept commented on purpose)
-- =============================================================================
-- 1) Inspect the duplicates first:
--    select * from public.bible_verses
--    where book_name = '47-Matthew' and chapter_number = 12 and verse_number in (3, 4)
--    order by verse_number, id;
--
-- 2) If ids 28230 / 28231 are exact copies of 28184 / 28185, remove them and then
--    enforce uniqueness:
--    delete from public.bible_verses where id in (28230, 28231);
--    create unique index if not exists bible_verses_book_chapter_verse_uniq
--      on public.bible_verses (book_name, chapter_number, verse_number);
--
-- 3) Wisdom 13:19 (id 18708) has empty text in the source; fill it or leave it:
--    select * from public.bible_verses where id = 18708;
--
-- =============================================================================
-- VERIFY (run after applying)
-- =============================================================================
--   select relrowsecurity from pg_class where oid = 'public.bible_verses'::regclass;   -- true
--   select policyname, cmd, roles from pg_policies where tablename = 'bible_verses';  -- 1 SELECT policy
--   select count(*) from public.search_bible_verses('الله', 5, 0);                     -- 5
--   -- As the anon role this must FAIL with "permission denied":
--   --   set role anon; insert into public.bible_verses(book_name) values ('x'); reset role;

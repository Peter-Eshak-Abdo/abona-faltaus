-- Migration: 20261214010000_orthodox_rag_hybrid_search.sql
-- Description: full-text arm of the chatbot's hybrid retrieval (vector + FTS fused with RRF in
-- lib/orthodox-rag.ts). Without this RPC the app runs vector-only (it detects PGRST202).
--
-- Why an index + RPC: an unindexed `content ILIKE '%…%'` over the 21k passages took ~3.3 s in
-- production — longer than the chat's whole 2.5 s retrieval budget. The GIN index over an
-- Arabic-normalized tsvector answers in milliseconds.
--
-- Idempotent. Run by hand in the Supabase SQL editor (CREATE INDEX on 21k rows takes a few seconds).

-- Same normalisation as lib/arabic-search.ts (also defined by the bible search migration; repeated
-- here so this file does not depend on it having been applied).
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

create index if not exists orthodox_docs_fts_norm_idx
  on public.orthodox_documents
  using gin (to_tsvector('simple'::regconfig, public.bible_normalize(content)));

-- terms: up to 8 words chosen by the app (ragQueryTerms: normalized, clitics stripped, letters only).
-- Each becomes a prefix match OR'ed together; anything that is not a letter/digit is dropped here
-- as well, so the tsquery can never be malformed or injected.
create or replace function public.search_orthodox_documents_text(
  terms text[],
  match_count int default 8,
  filter_category text default null
)
returns table (
  id uuid,
  corpus_category text,
  author text,
  work_title text,
  reference_location text,
  content text,
  metadata jsonb,
  rank real
)
language sql
stable
set search_path = ''
as $$
  with words as (
    select distinct regexp_replace(public.bible_normalize(t), '[^ء-يa-z0-9]', '', 'g') as w
    from unnest(terms[1:8]) as t
  ),
  q as (
    select to_tsquery('simple'::regconfig, string_agg(w || ':*', ' | ')) as tsq
    from words
    where length(w) >= 2
  )
  select od.id, od.corpus_category, od.author, od.work_title, od.reference_location, od.content, od.metadata,
         ts_rank(to_tsvector('simple'::regconfig, public.bible_normalize(od.content)), q.tsq) as rank
  from public.orthodox_documents od
  cross join q
  where q.tsq is not null
    and to_tsvector('simple'::regconfig, public.bible_normalize(od.content)) @@ q.tsq
    and (filter_category is null or od.corpus_category = filter_category)
  order by rank desc
  limit least(greatest(coalesce(match_count, 8), 1), 20);
$$;

revoke all on function public.search_orthodox_documents_text(text[], int, text) from public;
grant execute on function public.search_orthodox_documents_text(text[], int, text) to anon, authenticated, service_role;

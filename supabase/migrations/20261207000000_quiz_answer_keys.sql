-- =============================================================================
-- Quiz answer keys: move `correctAnswer` OUT of the anon-readable `quizzes.questions`.
--
-- Problem: `quizzes.questions[*].correctAnswer` is readable by anyone with the public anon key
-- (verified: GET /rest/v1/quizzes?select=questions returns every answer). Players could cheat.
--
-- After this migration:
--   * public.quiz_answer_keys(quiz_id, answers jsonb) holds the index-aligned answers.
--     RLS on; anon has NO access; an authenticated user may read only keys of quizzes they created.
--     The app reads it server-side with the service role (/api/quizzes/[id]/submit-answer, /host-data).
--   * A trigger on public.quizzes strips `correctAnswer` from every INSERT/UPDATE of `questions` and
--     writes the answers to quiz_answer_keys. Existing client code that saves questions with answers
--     keeps working unchanged; the answers simply never land in the public column.
--   * Existing rows are back-filled.
--
-- Idempotent: safe to run more than once. Run in Supabase Dashboard -> SQL Editor.
-- Requires the app version that ships lib/quiz-answers*.ts (it also works before the migration).
-- =============================================================================

-- 1) Table (quiz_id uses the same type as quizzes.id, whatever it is) --------------------------
do $$
declare
  id_type text;
begin
  select format_type(a.atttypid, a.atttypmod) into id_type
  from pg_attribute a
  where a.attrelid = 'public.quizzes'::regclass and a.attname = 'id' and not a.attisdropped;

  if to_regclass('public.quiz_answer_keys') is null then
    execute format($f$
      create table public.quiz_answer_keys (
        quiz_id    %s primary key
                   references public.quizzes(id) on delete cascade
                   deferrable initially deferred,
        answers    jsonb not null default '[]'::jsonb,
        updated_at timestamptz not null default now()
      )$f$, id_type);
  end if;
end $$;

comment on table public.quiz_answer_keys is
  'Index-aligned correct answers for quizzes.questions. Never exposed to anon; read server-side.';

-- 2) Lock it down ----------------------------------------------------------------------------
alter table public.quiz_answer_keys enable row level security;
revoke all on public.quiz_answer_keys from anon;
revoke all on public.quiz_answer_keys from authenticated;
grant select on public.quiz_answer_keys to authenticated;

drop policy if exists quiz_answer_keys_owner_read on public.quiz_answer_keys;
create policy quiz_answer_keys_owner_read on public.quiz_answer_keys
  for select to authenticated
  using (exists (
    select 1 from public.quizzes q
    where q.id = quiz_answer_keys.quiz_id
      and q.created_by::text = auth.uid()::text
  ));
-- No INSERT/UPDATE/DELETE policy on purpose: only the trigger below (SECURITY DEFINER) and the
-- service role write here.

-- 3) Trigger: strip answers from quizzes.questions and store them in quiz_answer_keys ----------
create or replace function public.quizzes_extract_answer_key()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  key jsonb;
begin
  if new.questions is null or jsonb_typeof(new.questions::jsonb) <> 'array' then
    return new;
  end if;

  -- Only act when the incoming payload actually carries answers. An update that sends already
  -- stripped questions must NOT wipe the stored key.
  if not exists (
    select 1 from jsonb_array_elements(new.questions::jsonb) e
    where jsonb_typeof(e) = 'object' and e ? 'correctAnswer'
  ) then
    return new;
  end if;

  select coalesce(jsonb_agg(
           case when jsonb_typeof(e) = 'object' and jsonb_typeof(e->'correctAnswer') = 'number'
                then e->'correctAnswer' else 'null'::jsonb end
           order by ord), '[]'::jsonb)
    into key
  from jsonb_array_elements(new.questions::jsonb) with ordinality as t(e, ord);

  insert into public.quiz_answer_keys as k (quiz_id, answers, updated_at)
  values (new.id, key, now())
  on conflict (quiz_id) do update set answers = excluded.answers, updated_at = now();

  new.questions := (
    select coalesce(jsonb_agg(
             case when jsonb_typeof(e) = 'object' then e - 'correctAnswer' - 'explanation' else e end
             order by ord), '[]'::jsonb)
    from jsonb_array_elements(new.questions::jsonb) with ordinality as t(e, ord)
  );
  return new;
end;
$$;

revoke all on function public.quizzes_extract_answer_key() from public, anon, authenticated;

drop trigger if exists quizzes_extract_answer_key on public.quizzes;
create trigger quizzes_extract_answer_key
  before insert or update of questions on public.quizzes
  for each row execute function public.quizzes_extract_answer_key();

-- 4) Back-fill existing quizzes (fires the trigger for rows that still embed answers) -----------
update public.quizzes
set questions = questions
where questions is not null
  and jsonb_typeof(questions::jsonb) = 'array'
  and exists (
  select 1 from jsonb_array_elements(questions::jsonb) e
  where jsonb_typeof(e) = 'object' and e ? 'correctAnswer'
);

-- =============================================================================
-- VERIFY (expected results in comments)
-- =============================================================================
-- a) No public question carries an answer any more            -> 0
--    select count(*) from public.quizzes q, jsonb_array_elements(q.questions::jsonb) e
--    where e ? 'correctAnswer';
-- b) Every quiz with questions has a key                        -> 0
--    select count(*) from public.quizzes q
--    where jsonb_array_length(q.questions::jsonb) > 0
--      and not exists (select 1 from public.quiz_answer_keys k where k.quiz_id = q.id);
-- c) anon cannot read keys: in a terminal,
--    curl "$SUPABASE_URL/rest/v1/quiz_answer_keys?select=*" -H "apikey: $ANON" -H "Authorization: Bearer $ANON"
--    -> 401/permission denied (or [] ), never answers.
--
-- ROLLBACK (only if you must; it re-exposes answers). Order matters:
--   drop trigger if exists quizzes_extract_answer_key on public.quizzes;
--   update public.quizzes q set questions = (
--     select jsonb_agg(case when jsonb_typeof(k.answers->(t.ord::int - 1)) = 'number'
--                           then t.e || jsonb_build_object('correctAnswer', k.answers->(t.ord::int - 1))
--                           else t.e end order by t.ord)
--     from jsonb_array_elements(q.questions::jsonb) with ordinality t(e, ord))
--   from public.quiz_answer_keys k where k.quiz_id = q.id;
--   drop function if exists public.quizzes_extract_answer_key();
--   drop table if exists public.quiz_answer_keys;

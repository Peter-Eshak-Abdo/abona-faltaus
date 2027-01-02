-- 20270103000000_platform_tools.sql
-- Idempotent. Run by hand in the Supabase SQL editor, after 20270102000000_ministry_tools.sql. Safe to re-run.
--
--   1. hymn_timings: when every word of a hymn is sung, tapped by the admin on /admin/hymns. Public to read.
--   2. site_feedback: notes and suggestions from the button on every page. Only the server reads and writes it.
--   3. quiz_score_revisions: every change of a quiz's result after the game, with the reason. Written once, never changed.
--
-- The site works without it: timings come from public/data/hymn-timings.json, feedback goes to the owner's e-mail (or the
-- visitor's own mail app), and the review of a quiz can be read but not applied.
BEGIN;

-- 1. Hymn timings -------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hymn_timings (
  hymn_id     text PRIMARY KEY CHECK (hymn_id ~ '^[a-z0-9-]{1,60}$'),
  timing      jsonb NOT NULL CHECK (jsonb_typeof(timing) = 'object' AND octet_length(timing::text) <= 200000),
  updated_by  uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hymn_timings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hymn_timings FROM PUBLIC, anon, authenticated;
GRANT SELECT (hymn_id, timing, updated_at) ON public.hymn_timings TO anon, authenticated;
GRANT ALL ON public.hymn_timings TO service_role;
DROP POLICY IF EXISTS "Hymn timings: everybody reads" ON public.hymn_timings;
CREATE POLICY "Hymn timings: everybody reads" ON public.hymn_timings FOR SELECT TO anon, authenticated USING (true);

-- 2. Feedback -----------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_feedback (
  id           uuid PRIMARY KEY,
  category     text NOT NULL CHECK (category IN ('text', 'bug', 'idea', 'design', 'other')),
  message      text NOT NULL CHECK (char_length(message) BETWEEN 3 AND 2000),
  contact      text CHECK (char_length(contact) <= 120),
  context      jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(context) = 'object' AND octet_length(context::text) <= 8000),
  screenshot   text CHECK (octet_length(screenshot) <= 400000 AND screenshot ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$'),
  has_screenshot boolean GENERATED ALWAYS AS (screenshot IS NOT NULL) STORED,
  status       text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'resolved', 'spam')),
  user_id      uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  resolved_at  timestamptz
);
CREATE INDEX IF NOT EXISTS site_feedback_status_idx ON public.site_feedback (status, created_at DESC);
ALTER TABLE public.site_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_feedback FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.site_feedback TO service_role;

-- 3. The result of a quiz, reviewed after the game -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.quiz_score_revisions (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  quiz_id     uuid NOT NULL REFERENCES public.quizzes (id) ON DELETE CASCADE,
  revision    integer NOT NULL CHECK (revision > 0),
  changes     jsonb NOT NULL CHECK (jsonb_typeof(changes) = 'object' AND octet_length(changes::text) <= 200000),
  before      jsonb NOT NULL,
  after       jsonb NOT NULL,
  note        text CHECK (char_length(note) <= 500),
  created_by  uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quiz_id, revision)
);
ALTER TABLE public.quiz_score_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quiz_score_revisions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.quiz_score_revisions FROM service_role;
GRANT SELECT ON public.quiz_score_revisions TO service_role;

-- A revision is never changed, and goes only when its quiz goes. (An account that is deleted leaves its name out.)
CREATE OR REPLACE FUNCTION public.quiz_revision_is_final() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM public.quizzes WHERE id = OLD.quiz_id) THEN RAISE EXCEPTION 'revision_is_final' USING ERRCODE = 'P0001'; END IF;
    RETURN OLD;
  END IF;
  IF NEW.created_by IS NULL AND (to_jsonb(NEW) - 'created_by') = (to_jsonb(OLD) - 'created_by') THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'revision_is_final' USING ERRCODE = 'P0001';
END $$;
DROP TRIGGER IF EXISTS quiz_revision_is_final ON public.quiz_score_revisions;
CREATE TRIGGER quiz_revision_is_final BEFORE UPDATE OR DELETE ON public.quiz_score_revisions FOR EACH ROW EXECUTE FUNCTION public.quiz_revision_is_final();

-- All or nothing: the scores of every team, the marks of the answers and the revision. Refused when somebody else saved a
-- revision meanwhile, or an answer or a team came in after the page was calculated.
--   p_scores  [{"group_id": "...", "score": 1200}]      p_accepted  {"0": [1, 2]}  (question -> choices that are right)
CREATE OR REPLACE FUNCTION public.apply_quiz_review(p_quiz uuid, p_last integer, p_answers integer, p_changes jsonb, p_scores jsonb, p_accepted jsonb, p_note text, p_by uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_last integer;
  v_before jsonb;
BEGIN
  PERFORM 1 FROM public.quizzes WHERE id = p_quiz FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001'; END IF;
  SELECT coalesce(max(revision), 0) INTO v_last FROM public.quiz_score_revisions WHERE quiz_id = p_quiz;
  IF v_last <> p_last OR (SELECT count(*) FROM public.quiz_responses WHERE quiz_id = p_quiz) <> p_answers THEN
    RAISE EXCEPTION 'changed_meanwhile' USING ERRCODE = 'P0001';
  END IF;
  PERFORM 1 FROM public.quiz_groups WHERE quiz_id = p_quiz FOR UPDATE;
  IF (SELECT array_agg(id::text ORDER BY id::text) FROM public.quiz_groups WHERE quiz_id = p_quiz)
     IS DISTINCT FROM (SELECT array_agg(s ->> 'group_id' ORDER BY s ->> 'group_id') FROM jsonb_array_elements(p_scores) s) THEN
    RAISE EXCEPTION 'changed_meanwhile' USING ERRCODE = 'P0001';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('group_id', id, 'name', group_name, 'score', coalesce(score, 0)) ORDER BY id), '[]') INTO v_before FROM public.quiz_groups WHERE quiz_id = p_quiz;
  UPDATE public.quiz_groups g SET score = (s ->> 'score')::integer FROM jsonb_array_elements(p_scores) s WHERE g.quiz_id = p_quiz AND g.id::text = s ->> 'group_id';
  UPDATE public.quiz_responses r SET is_correct = (p_accepted -> r.question_index::text) @> to_jsonb(r.choice_index)
    WHERE r.quiz_id = p_quiz AND p_accepted ? r.question_index::text;
  INSERT INTO public.quiz_score_revisions (quiz_id, revision, changes, before, after, note, created_by)
    VALUES (p_quiz, v_last + 1, p_changes, v_before, p_scores, nullif(p_note, ''), p_by);
  RETURN v_last + 1;
END $$;
REVOKE ALL ON FUNCTION public.apply_quiz_review(uuid, integer, integer, jsonb, jsonb, jsonb, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_quiz_review(uuid, integer, integer, jsonb, jsonb, jsonb, text, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.quiz_revision_is_final() FROM PUBLIC, anon, authenticated;

COMMIT;

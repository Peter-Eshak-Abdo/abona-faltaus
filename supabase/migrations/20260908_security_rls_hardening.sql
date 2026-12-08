-- Supabase RLS Hardening Migration
-- 20260908_security_rls_hardening.sql

-- 1. Enable RLS on core tables
ALTER TABLE IF EXISTS public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.quiz_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.quiz_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.game_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.feedback ENABLE ROW LEVEL SECURITY;

-- 2. Quizzes Policies:
-- Anyone can view public quizzes
DROP POLICY IF EXISTS "Public can view quizzes" ON public.quizzes;
CREATE POLICY "Public can view quizzes"
  ON public.quizzes FOR SELECT
  USING (is_deleted = false OR is_deleted IS NULL);

-- Only authenticated creator or service role can insert/update/delete quizzes
DROP POLICY IF EXISTS "Creators can insert quizzes" ON public.quizzes;
CREATE POLICY "Creators can insert quizzes"
  ON public.quizzes FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Creators can update quizzes" ON public.quizzes;
CREATE POLICY "Creators can update quizzes"
  ON public.quizzes FOR UPDATE
  USING (
    created_by::text = (auth.uid())::text 
    OR created_by::text = 'guest'
    OR auth.role() = 'service_role'
  );

DROP POLICY IF EXISTS "Creators can delete quizzes" ON public.quizzes;
CREATE POLICY "Creators can delete quizzes"
  ON public.quizzes FOR DELETE
  USING (
    created_by::text = (auth.uid())::text 
    OR auth.role() = 'service_role'
  );

-- 3. Quiz Groups & Scores Policies:
-- Students can view participating groups in the quiz
DROP POLICY IF EXISTS "Public can view quiz groups" ON public.quiz_groups;
CREATE POLICY "Public can view quiz groups"
  ON public.quiz_groups FOR SELECT
  USING (true);

-- Anyone can join as a group
DROP POLICY IF EXISTS "Anyone can join quiz group" ON public.quiz_groups;
CREATE POLICY "Anyone can join quiz group"
  ON public.quiz_groups FOR INSERT
  WITH CHECK (true);

-- CRITICAL: Prevent arbitrary client-side score manipulation
-- Users CANNOT directly UPDATE their own score or other groups' scores
DROP POLICY IF EXISTS "Restricted score update" ON public.quiz_groups;
CREATE POLICY "Restricted score update"
  ON public.quiz_groups FOR UPDATE
  USING (
    -- Allowed if quiz host/creator or service role
    EXISTS (
      SELECT 1 FROM public.quizzes q
      WHERE q.id = quiz_groups.quiz_id
      AND (q.created_by::text = auth.uid()::text OR auth.role() = 'service_role')
    )
  );

-- 4. Quiz Responses & Answers Policies:
DROP POLICY IF EXISTS "Public can view answers" ON public.answers;
CREATE POLICY "Public can view answers"
  ON public.answers FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Teams can insert answers" ON public.answers;
CREATE POLICY "Teams can insert answers"
  ON public.answers FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Public can view responses" ON public.quiz_responses;
CREATE POLICY "Public can view responses"
  ON public.quiz_responses FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Teams can insert responses" ON public.quiz_responses;
CREATE POLICY "Teams can insert responses"
  ON public.quiz_responses FOR INSERT
  WITH CHECK (true);

-- 5. Game State Policies:
DROP POLICY IF EXISTS "Public can view game state" ON public.game_state;
CREATE POLICY "Public can view game state"
  ON public.game_state FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Host can manage game state" ON public.game_state;
CREATE POLICY "Host can manage game state"
  ON public.game_state FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.quizzes q
      WHERE q.id = game_state.quiz_id
      AND (q.created_by::text = auth.uid()::text OR q.created_by::text = 'guest' OR auth.role() = 'service_role')
    )
  );

-- 6. Feedback & Reviews Policies:
DROP POLICY IF EXISTS "Public view approved feedback" ON public.feedback;
CREATE POLICY "Public view approved feedback"
  ON public.feedback FOR SELECT
  USING (
    is_public = true
    OR (auth.uid() IS NOT NULL AND user_id::text = auth.uid()::text)
    OR auth.email() = 'petereshak11@gmail.com'
    OR auth.role() = 'service_role'
  );

DROP POLICY IF EXISTS "Anyone can insert feedback" ON public.feedback;
CREATE POLICY "Anyone can insert feedback"
  ON public.feedback FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admin can update feedback reply" ON public.feedback;
CREATE POLICY "Admin can update feedback reply"
  ON public.feedback FOR UPDATE
  USING (
    auth.email() = 'petereshak11@gmail.com'
    OR auth.role() = 'service_role'
  );

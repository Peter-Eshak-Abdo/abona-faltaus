-- ==========================================================
-- المرحلة 1 — الأساس (Phase 1: Foundation Migration)
-- موقع أبونا فلتاؤس - Abona Faltaus
-- ==========================================================

-- ----------------------------------------------------------
-- 1. إضافة Admin Code للمسابقات (Quizzes Admin Code)
-- ----------------------------------------------------------
ALTER TABLE IF EXISTS public.quizzes
ADD COLUMN IF NOT EXISTS admin_code VARCHAR(10) UNIQUE;

CREATE INDEX IF NOT EXISTS idx_quizzes_admin_code
ON public.quizzes(admin_code);

CREATE OR REPLACE FUNCTION generate_admin_code()
RETURNS VARCHAR(10) AS $$
DECLARE
  chars TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  result VARCHAR(10) := '';
  i INT;
BEGIN
  FOR i IN 1..10 LOOP
    result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  END LOOP;
  RETURN result;
END;
$$ LANGUAGE plpgsql;

UPDATE public.quizzes
SET admin_code = generate_admin_code()
WHERE admin_code IS NULL;

-- ----------------------------------------------------------
-- 2. جدول الإشعارات المجدولة (Notification Schedules)
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_schedules (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  type VARCHAR(50) NOT NULL UNIQUE, -- 'verse', 'quote', 'confession', 'mass'
  cron_expression VARCHAR(100),
  is_active BOOLEAN DEFAULT true,
  last_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO public.notification_schedules (type, cron_expression) VALUES
  ('verse', '0 7 * * *'),
  ('quote', '0 20 * * *'),
  ('mass', '0 6 * * 0'),
  ('confession', '0 18 * * 5')
ON CONFLICT (type) DO NOTHING;

-- ----------------------------------------------------------
-- 3. تتبع استخدام المحتوى (Content Views Analytics)
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.content_views (
  id BIGSERIAL PRIMARY KEY,
  content_type VARCHAR(50) NOT NULL, -- 'hymn', 'bible', 'quiz', 'chat'
  content_id VARCHAR(200),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_content_views_type ON public.content_views(content_type);
CREATE INDEX IF NOT EXISTS idx_content_views_created ON public.content_views(created_at);
CREATE INDEX IF NOT EXISTS idx_content_views_user_id ON public.content_views(user_id);

-- ----------------------------------------------------------
-- 4. جداول المقالات والتفاعلات (Articles & Reactions)
-- ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.articles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title VARCHAR(500) NOT NULL,
  content TEXT NOT NULL,
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  category VARCHAR(100),
  is_published BOOLEAN DEFAULT false,
  likes_count INT DEFAULT 0,
  views_count INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.article_comments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  article_id UUID REFERENCES public.articles(id) ON DELETE CASCADE,
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  is_approved BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.article_likes (
  article_id UUID REFERENCES public.articles(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (article_id, user_id)
);

CREATE OR REPLACE FUNCTION increment_article_likes(article_id UUID)
RETURNS VOID AS $$
  UPDATE public.articles SET likes_count = likes_count + 1 WHERE id = article_id;
$$ LANGUAGE sql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION decrement_article_likes(article_id UUID)
RETURNS VOID AS $$
  UPDATE public.articles SET likes_count = GREATEST(0, likes_count - 1) WHERE id = article_id;
$$ LANGUAGE sql SECURITY DEFINER;

-- ----------------------------------------------------------
-- 5. تحديث meeting_days بـ created_by
-- ----------------------------------------------------------
ALTER TABLE IF EXISTS public.meeting_days
ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_meeting_days_created_by
ON public.meeting_days(created_by);

CREATE INDEX IF NOT EXISTS idx_meeting_days_code
ON public.meeting_days(code);

-- ----------------------------------------------------------
-- 6. فهارس الأداء (Performance Indexes)
-- ----------------------------------------------------------
-- Bible Verses Search (GIN Index)
CREATE INDEX IF NOT EXISTS idx_bible_plain_text
ON public.bible_verses USING gin(to_tsvector('arabic', plain_text));

-- Quiz Indexes
CREATE INDEX IF NOT EXISTS idx_quizzes_created_by
ON public.quizzes(created_by, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quizzes_not_deleted
ON public.quizzes(created_by) WHERE is_deleted = false;

-- Game state & answers
CREATE INDEX IF NOT EXISTS idx_game_state_quiz_id
ON public.game_state(quiz_id);

CREATE INDEX IF NOT EXISTS idx_answers_quiz_question
ON public.answers(quiz_id, question_id);

-- Daily verses pool
CREATE INDEX IF NOT EXISTS idx_daily_verses_unused
ON public.daily_verses_pool(used_date) WHERE used_date IS NULL;

-- ----------------------------------------------------------
-- 7. سياسات الأمان (Row Level Security - RLS)
-- ملاحظة: تم تحسين الاستعلامات باستخدام `(select auth.uid())`
-- لضمان تنفيذها مرة واحدة لكل استعلام وتفادي استدعاء الدالة لكل سطر
-- ----------------------------------------------------------

-- Quizzes
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own quizzes" ON public.quizzes;
DROP POLICY IF EXISTS "Users can insert own quizzes" ON public.quizzes;
DROP POLICY IF EXISTS "Users can update own quizzes" ON public.quizzes;
DROP POLICY IF EXISTS "Users can delete own quizzes" ON public.quizzes;

CREATE POLICY "Users can view own quizzes" ON public.quizzes
  FOR SELECT USING ((select auth.uid()) = created_by OR is_deleted = false);

CREATE POLICY "Users can insert own quizzes" ON public.quizzes
  FOR INSERT WITH CHECK ((select auth.uid()) = created_by);

CREATE POLICY "Users can update own quizzes" ON public.quizzes
  FOR UPDATE USING ((select auth.uid()) = created_by);

CREATE POLICY "Users can delete own quizzes" ON public.quizzes
  FOR DELETE USING ((select auth.uid()) = created_by);

-- Bible Favorites
ALTER TABLE public.bible_favorites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own favorites" ON public.bible_favorites;

CREATE POLICY "Users manage own favorites" ON public.bible_favorites
  FOR ALL USING ((select auth.uid()) = user_id);

-- Meeting Days
ALTER TABLE public.meeting_days ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read meeting days" ON public.meeting_days;
DROP POLICY IF EXISTS "Authenticated can create meeting days" ON public.meeting_days;
DROP POLICY IF EXISTS "Creator can update meeting days" ON public.meeting_days;

CREATE POLICY "Anyone can read meeting days" ON public.meeting_days
  FOR SELECT USING (true);

CREATE POLICY "Authenticated can create meeting days" ON public.meeting_days
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Creator can update meeting days" ON public.meeting_days
  FOR UPDATE USING ((select auth.uid()) = created_by OR created_by IS NULL);

-- Conversations
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users see own conversations" ON public.conversations;

CREATE POLICY "Users see own conversations" ON public.conversations
  FOR ALL USING ((select auth.uid()) = user_id);

-- Messages
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users see own messages" ON public.messages;

CREATE POLICY "Users see own messages" ON public.messages
  FOR ALL USING (
    (select auth.uid()) = (
      SELECT user_id FROM public.conversations
      WHERE id = conversation_id
    )
  );

-- Feedback
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can insert feedback" ON public.feedback;
DROP POLICY IF EXISTS "Users see own feedback or public" ON public.feedback;

CREATE POLICY "Anyone can insert feedback" ON public.feedback
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Users see own feedback or public" ON public.feedback
  FOR SELECT USING (
    (select auth.uid()) = user_id OR
    is_public = true
  );

-- Profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public profiles are viewable" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

CREATE POLICY "Public profiles are viewable" ON public.profiles
  FOR SELECT USING (true);

CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING ((select auth.uid()) = id);

-- Articles
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view published articles" ON public.articles;
DROP POLICY IF EXISTS "Authenticated users can create articles" ON public.articles;
DROP POLICY IF EXISTS "Authors can update own articles" ON public.articles;

CREATE POLICY "Anyone can view published articles" ON public.articles
  FOR SELECT USING (is_published = true OR (select auth.uid()) = author_id);

CREATE POLICY "Authenticated users can create articles" ON public.articles
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Authors can update own articles" ON public.articles
  FOR UPDATE USING ((select auth.uid()) = author_id);

-- Article Comments
ALTER TABLE public.article_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view approved comments" ON public.article_comments;
DROP POLICY IF EXISTS "Authenticated users can post comments" ON public.article_comments;

CREATE POLICY "Anyone can view approved comments" ON public.article_comments
  FOR SELECT USING (is_approved = true OR (select auth.uid()) = author_id);

CREATE POLICY "Authenticated users can post comments" ON public.article_comments
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Article Likes
ALTER TABLE public.article_likes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own likes" ON public.article_likes;

CREATE POLICY "Users can manage own likes" ON public.article_likes
  FOR ALL USING ((select auth.uid()) = user_id);

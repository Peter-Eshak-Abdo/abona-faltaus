-- ==========================================================
-- المرحلة 4 — التلميع والأداء (Phase 4: Polish & Performance)
-- موقع أبونا فلتاؤس - Abona Faltaus
-- ==========================================================

-- ----------------------------------------------------------
-- 1. Full-Text Search للكتاب المقدس (Bible Full-Text Search)
-- ----------------------------------------------------------
-- إضافة عمود وفهرس البحث السريع باللغة العربية على نصوص الآيات (vocalized_text)
ALTER TABLE IF EXISTS public.bible_verses
ADD COLUMN IF NOT EXISTS fts_vector tsvector
GENERATED ALWAYS AS (to_tsvector('arabic', coalesce(vocalized_text, ''))) STORED;

CREATE INDEX IF NOT EXISTS idx_bible_verses_fts
ON public.bible_verses USING gin(fts_vector);

-- دالة البحث في الكتاب المقدس باستخدام Full Text Search
CREATE OR REPLACE FUNCTION search_bible_verses(
  search_query TEXT,
  match_limit INT DEFAULT 50,
  match_offset INT DEFAULT 0
)
RETURNS TABLE (
  id BIGINT,
  book_name TEXT,
  chapter_number INT,
  verse_number INT,
  vocalized_text TEXT,
  rank REAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    b.id,
    b.book_name::TEXT,
    b.chapter_number::INT,
    b.verse_number::INT,
    b.vocalized_text::TEXT,
    ts_rank(b.fts_vector, plainto_tsquery('arabic', search_query)) as rank
  FROM public.bible_verses b
  WHERE b.fts_vector @@ plainto_tsquery('arabic', search_query)
     OR b.vocalized_text ILIKE '%' || search_query || '%'
  ORDER BY rank DESC, b.id ASC
  LIMIT match_limit
  OFFSET match_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ----------------------------------------------------------
-- 2. Trigger لإنشاء Admin Code للمسابقات تلقائياً (Trigger / Automation)
-- ----------------------------------------------------------
CREATE OR REPLACE FUNCTION set_quiz_admin_code_trigger()
RETURNS TRIGGER AS $$
DECLARE
  chars TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  new_code VARCHAR(10) := '';
  i INT;
  is_duplicate BOOLEAN := TRUE;
BEGIN
  IF NEW.admin_code IS NULL OR NEW.admin_code = '' THEN
    WHILE is_duplicate LOOP
      new_code := '';
      FOR i IN 1..10 LOOP
        new_code := new_code || substr(chars, floor(random() * length(chars) + 1)::int, 1);
      END LOOP;
      
      -- التحقق من عدم التكرار
      SELECT EXISTS(SELECT 1 FROM public.quizzes WHERE admin_code = new_code) INTO is_duplicate;
    END LOOP;
    
    NEW.admin_code := new_code;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_auto_quiz_admin_code ON public.quizzes;

CREATE TRIGGER trigger_auto_quiz_admin_code
BEFORE INSERT ON public.quizzes
FOR EACH ROW
EXECUTE FUNCTION set_quiz_admin_code_trigger();


-- ----------------------------------------------------------
-- 3. دالة تتبع المشاهدات والتفاعل (Analytics Tracker Helper)
-- ----------------------------------------------------------
CREATE OR REPLACE FUNCTION track_content_view(
  p_content_type VARCHAR(50),
  p_content_id VARCHAR(200),
  p_user_id UUID DEFAULT NULL
)
RETURNS VOID AS $$
BEGIN
  INSERT INTO public.content_views (content_type, content_id, user_id, created_at)
  VALUES (p_content_type, p_content_id, coalesce(p_user_id, auth.uid()), NOW());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ----------------------------------------------------------
-- 4. صلاحيات الدوال (Permissions)
-- ----------------------------------------------------------
GRANT EXECUTE ON FUNCTION search_bible_verses(TEXT, INT, INT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION track_content_view(VARCHAR, VARCHAR, UUID) TO anon, authenticated, service_role;

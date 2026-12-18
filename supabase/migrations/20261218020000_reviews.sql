-- 20261218020000_reviews.sql
-- Idempotent. Run by hand in the Supabase SQL editor. Safe to re-run.
--
-- Community reviews: one review (1 to 5 stars and a text) per account, which its author can change or delete.
--   * signed-in members read every approved review;
--   * visitors read only the summary of the home page, through review_summary() (no user ids, no e-mail);
--   * nobody can write in another member's name, approve a hidden review or write the team's reply: those columns are not
--     granted, and the trigger below sets the author and the dates itself.
-- The older `feedback` table (messages with a mark out of 10) stays as it is; section 5 copies its public reviews once.

-- 1. Table ------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  rating       smallint NOT NULL,
  comment      text NOT NULL,
  display_name text,
  avatar_url   text,
  status       text NOT NULL DEFAULT 'approved',
  admin_reply  text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_one_per_user') THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_one_per_user UNIQUE (user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_rating_range') THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_rating_range CHECK (rating BETWEEN 1 AND 5);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_comment_len') THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_comment_len CHECK (char_length(comment) BETWEEN 3 AND 1000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_name_len') THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_name_len CHECK (display_name IS NULL OR char_length(display_name) <= 80);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_avatar_https') THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_avatar_https CHECK (avatar_url IS NULL OR (avatar_url LIKE 'https://%' AND char_length(avatar_url) <= 500));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reviews_status_known') THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_status_known CHECK (status IN ('approved', 'hidden'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS reviews_recent_idx ON public.reviews (updated_at DESC, id DESC) WHERE status = 'approved';

-- 2. The author and the dates are never taken from the request --------------------------------------
CREATE OR REPLACE FUNCTION public.reviews_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NOT NULL THEN
      NEW.user_id := auth.uid();
      NEW.created_at := now();
      NEW.updated_at := now();
    END IF;
  ELSE
    NEW.id := OLD.id;
    NEW.user_id := OLD.user_id;
    NEW.created_at := OLD.created_at;
    IF (NEW.rating, NEW.comment) IS DISTINCT FROM (OLD.rating, OLD.comment) THEN
      NEW.updated_at := now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS reviews_before_write ON public.reviews;
CREATE TRIGGER reviews_before_write
  BEFORE INSERT OR UPDATE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.reviews_before_write();

-- 3. Who may do what --------------------------------------------------------------------------------
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Reviews: members read approved" ON public.reviews;
DROP POLICY IF EXISTS "Reviews: write own" ON public.reviews;
DROP POLICY IF EXISTS "Reviews: change own" ON public.reviews;
DROP POLICY IF EXISTS "Reviews: delete own" ON public.reviews;
CREATE POLICY "Reviews: members read approved" ON public.reviews
  FOR SELECT TO authenticated USING (status = 'approved' OR user_id = (SELECT auth.uid()));
CREATE POLICY "Reviews: write own" ON public.reviews
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Reviews: change own" ON public.reviews
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Reviews: delete own" ON public.reviews
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- Supabase grants everything on new tables by default; `status`, `admin_reply` and the dates are not the author's.
REVOKE ALL ON public.reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.reviews TO authenticated;
GRANT INSERT (user_id, rating, comment, display_name, avatar_url) ON public.reviews TO authenticated;
GRANT UPDATE (rating, comment, display_name, avatar_url) ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;

-- 4. The summary everyone may see (home page) -------------------------------------------------------
CREATE OR REPLACE FUNCTION public.review_summary(recent_count integer DEFAULT 3)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM public.reviews WHERE status = 'approved'),
    'average', (SELECT coalesce(round(avg(rating), 1), 0) FROM public.reviews WHERE status = 'approved'),
    'stars', (
      SELECT jsonb_agg(coalesce(c.n, 0) ORDER BY s.star)
      FROM generate_series(1, 5) AS s (star)
      LEFT JOIN (SELECT rating, count(*) AS n FROM public.reviews WHERE status = 'approved' GROUP BY rating) AS c ON c.rating = s.star
    ),
    'recent', coalesce((
      SELECT jsonb_agg(to_jsonb(r) ORDER BY r.updated_at DESC)
      FROM (
        SELECT id, rating, left(comment, 280) AS comment, display_name, avatar_url, updated_at
        FROM public.reviews
        WHERE status = 'approved'
        ORDER BY updated_at DESC, id DESC
        LIMIT least(greatest(coalesce(recent_count, 3), 0), 6)
      ) AS r
    ), '[]'::jsonb)
  );
$$;
REVOKE ALL ON FUNCTION public.review_summary(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_summary(integer) TO anon, authenticated, service_role;

-- 5. Reviews members already published with the old form: the newest of each account, marks halved. -----
DO $$
BEGIN
  IF to_regclass('public.feedback') IS NULL THEN RETURN; END IF;
  INSERT INTO public.reviews (user_id, rating, comment, display_name, admin_reply, created_at, updated_at)
  SELECT DISTINCT ON (u.id)
         u.id,
         least(5, greatest(1, round(f.rating / 2.0)))::smallint,
         left(trim(f.feedback_text), 1000),
         left(nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', '')), ''), 80),
         f.admin_reply,
         f.created_at,
         f.created_at
  FROM public.feedback AS f
  JOIN auth.users AS u ON u.id::text = f.user_id::text
  WHERE f.is_public AND f.rating IS NOT NULL AND char_length(trim(coalesce(f.feedback_text, ''))) >= 3
  ORDER BY u.id, f.created_at DESC
  ON CONFLICT (user_id) DO NOTHING;
EXCEPTION WHEN undefined_column THEN
  RAISE NOTICE 'reviews: the old feedback table has other columns; nothing copied';
END $$;

-- Hide a review:   UPDATE public.reviews SET status = 'hidden' WHERE id = '…';
-- Answer a review: UPDATE public.reviews SET admin_reply = '…' WHERE id = '…';
NOTIFY pgrst, 'reload schema';

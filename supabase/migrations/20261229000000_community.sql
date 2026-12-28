-- 20261229000000_community.sql
-- Idempotent. Run by hand in the Supabase SQL editor. Safe to re-run.
--
-- The moderated community: discussions, reflections and prayer requests, comments, "I prayed", reports and bans.
--   * No role of the browser may touch these tables (row level security without policies, and no grants). Everything goes
--     through /api/community and /api/admin/community, so the content filter cannot be walked around.
--   * A post is always 'pending' until an admin approves it. A comment is 'approved' only when the filter found nothing.
--   * Three members reporting the same thing hide it until an admin has looked.
--   * Limits per account are kept here as well: the limits of the site count per server instance.

-- 1. Tables -----------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.community_posts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('discussion', 'reflection', 'prayer')),
  title         text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  body          text NOT NULL CHECK (char_length(body) BETWEEN 10 AND 3000),
  anonymous     boolean NOT NULL DEFAULT false,
  display_name  text CHECK (char_length(display_name) <= 80),
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  flags         text[] NOT NULL DEFAULT '{}',
  review_note   text CHECK (char_length(review_note) <= 300),
  reviewed_by   uuid,
  reviewed_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.community_comments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id       uuid NOT NULL REFERENCES public.community_posts (id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  body          text NOT NULL CHECK (char_length(body) BETWEEN 2 AND 1000),
  display_name  text CHECK (char_length(display_name) <= 80),
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  flags         text[] NOT NULL DEFAULT '{}',
  review_note   text CHECK (char_length(review_note) <= 300),
  reviewed_by   uuid,
  reviewed_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.community_prayers (
  post_id    uuid NOT NULL REFERENCES public.community_posts (id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE TABLE IF NOT EXISTS public.community_reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id     uuid REFERENCES public.community_posts (id) ON DELETE CASCADE,
  comment_id  uuid REFERENCES public.community_comments (id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  reason      text NOT NULL CHECK (reason IN ('abuse', 'sectarian', 'spam', 'privacy', 'doctrine', 'other')),
  note        text CHECK (char_length(note) <= 300),
  resolved_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(post_id, comment_id) = 1),
  UNIQUE (post_id, user_id),
  UNIQUE (comment_id, user_id)
);
CREATE TABLE IF NOT EXISTS public.community_bans (
  user_id    uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  until      timestamptz NOT NULL,
  reason     text CHECK (char_length(reason) <= 300),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS community_posts_feed_idx ON public.community_posts (created_at DESC, id) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS community_posts_author_idx ON public.community_posts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS community_posts_queue_idx ON public.community_posts (created_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS community_comments_post_idx ON public.community_comments (post_id, created_at);
CREATE INDEX IF NOT EXISTS community_comments_author_idx ON public.community_comments (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS community_comments_queue_idx ON public.community_comments (created_at) WHERE status = 'pending';

-- 2. Closed to the browser --------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['community_posts', 'community_comments', 'community_prayers', 'community_reports', 'community_bans'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- 3. Limits and bans --------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.community_before_insert()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE recent integer;
BEGIN
  IF EXISTS (SELECT 1 FROM public.community_bans WHERE user_id = NEW.user_id AND until > now()) THEN
    RAISE EXCEPTION 'community_banned';
  END IF;
  IF TG_TABLE_NAME = 'community_posts' THEN
    SELECT count(*) INTO recent FROM public.community_posts WHERE user_id = NEW.user_id AND created_at > now() - interval '24 hours';
    IF recent >= 5 THEN RAISE EXCEPTION 'community_limit'; END IF;
  ELSIF TG_TABLE_NAME = 'community_comments' THEN
    SELECT count(*) INTO recent FROM public.community_comments WHERE user_id = NEW.user_id AND created_at > now() - interval '1 hour';
    IF recent >= 20 THEN RAISE EXCEPTION 'community_limit'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.community_posts WHERE id = NEW.post_id AND status = 'approved') THEN
      RAISE EXCEPTION 'community_closed';
    END IF;
  ELSE
    SELECT count(*) INTO recent FROM public.community_reports WHERE user_id = NEW.user_id AND created_at > now() - interval '24 hours';
    IF recent >= 20 THEN RAISE EXCEPTION 'community_limit'; END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS community_posts_before ON public.community_posts;
CREATE TRIGGER community_posts_before BEFORE INSERT ON public.community_posts FOR EACH ROW EXECUTE FUNCTION public.community_before_insert();
DROP TRIGGER IF EXISTS community_comments_before ON public.community_comments;
CREATE TRIGGER community_comments_before BEFORE INSERT ON public.community_comments FOR EACH ROW EXECUTE FUNCTION public.community_before_insert();
DROP TRIGGER IF EXISTS community_reports_before ON public.community_reports;
CREATE TRIGGER community_reports_before BEFORE INSERT ON public.community_reports FOR EACH ROW EXECUTE FUNCTION public.community_before_insert();

-- 4. Three reports hide a post or a comment ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.community_after_report()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.post_id IS NOT NULL THEN
    IF (SELECT count(*) FROM public.community_reports WHERE post_id = NEW.post_id AND resolved_at IS NULL) >= 3 THEN
      UPDATE public.community_posts SET status = 'pending' WHERE id = NEW.post_id AND status = 'approved';
    END IF;
  ELSIF (SELECT count(*) FROM public.community_reports WHERE comment_id = NEW.comment_id AND resolved_at IS NULL) >= 3 THEN
    UPDATE public.community_comments SET status = 'pending' WHERE id = NEW.comment_id AND status = 'approved';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS community_reports_after ON public.community_reports;
CREATE TRIGGER community_reports_after AFTER INSERT ON public.community_reports FOR EACH ROW EXECUTE FUNCTION public.community_after_report();

-- 5. What a member sees -----------------------------------------------------------------------------
-- Approved posts and the member's own; no user ids, and no name on an anonymous one.
CREATE OR REPLACE FUNCTION public.community_feed(p_viewer uuid, p_kind text DEFAULT NULL, p_limit integer DEFAULT 10, p_offset integer DEFAULT 0, p_post uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH visible AS (
    SELECT * FROM public.community_posts
    WHERE (status = 'approved' OR user_id = p_viewer) AND (p_kind IS NULL OR kind = p_kind) AND (p_post IS NULL OR id = p_post)
  ), page AS (
    SELECT * FROM visible ORDER BY created_at DESC, id LIMIT least(greatest(p_limit, 1), 50) OFFSET greatest(p_offset, 0)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM visible),
    'posts', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id', p.id, 'kind', p.kind, 'title', p.title, 'body', p.body, 'anonymous', p.anonymous,
      'name', CASE WHEN p.anonymous THEN NULL ELSE p.display_name END,
      'status', p.status, 'at', p.created_at, 'mine', p.user_id = p_viewer,
      'note', CASE WHEN p.user_id = p_viewer THEN p.review_note END,
      'comments', (SELECT count(*) FROM public.community_comments c WHERE c.post_id = p.id AND c.status = 'approved'),
      'prayers', (SELECT count(*) FROM public.community_prayers a WHERE a.post_id = p.id),
      'prayed', EXISTS (SELECT 1 FROM public.community_prayers a WHERE a.post_id = p.id AND a.user_id = p_viewer)
    ) ORDER BY p.created_at DESC, p.id) FROM page p), '[]'::jsonb)
  );
$$;
CREATE OR REPLACE FUNCTION public.community_thread(p_viewer uuid, p_post uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(c.item ORDER BY c.created_at, c.id), '[]'::jsonb)
  FROM (
    SELECT c.created_at, c.id, jsonb_build_object('id', c.id, 'body', c.body, 'at', c.created_at, 'status', c.status, 'mine', c.user_id = p_viewer,
      -- The author of an anonymous request who answers under it must not give the name away.
      'author', c.user_id = p.user_id,
      'name', CASE WHEN p.anonymous AND c.user_id = p.user_id THEN NULL ELSE c.display_name END,
      'note', CASE WHEN c.user_id = p_viewer THEN c.review_note END) AS item
    FROM public.community_comments c
    JOIN public.community_posts p ON p.id = c.post_id
    WHERE c.post_id = p_post AND (p.status = 'approved' OR p.user_id = p_viewer) AND (c.status = 'approved' OR c.user_id = p_viewer)
    ORDER BY c.created_at, c.id LIMIT 200
  ) c;
$$;

-- 6. The queue of the admin -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.community_queue(p_status text DEFAULT 'pending', p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH items AS (
    SELECT 'post' AS target, id, id AS post_id, kind, title, body, anonymous, display_name, user_id, status, flags, review_note, created_at FROM public.community_posts
    UNION ALL
    SELECT 'comment', c.id, c.post_id, p.kind, p.title, c.body, false, c.display_name, c.user_id, c.status, c.flags, c.review_note, c.created_at
    FROM public.community_comments c JOIN public.community_posts p ON p.id = c.post_id
  ), counted AS (
    SELECT i.*, r.reports, r.open
    FROM items i
    CROSS JOIN LATERAL (
      SELECT coalesce(jsonb_agg(jsonb_build_object('reason', reason, 'note', note, 'at', created_at)), '[]'::jsonb) AS reports, count(*) AS open
      FROM public.community_reports r
      WHERE r.resolved_at IS NULL AND CASE WHEN i.target = 'post' THEN r.post_id = i.id ELSE r.comment_id = i.id END
    ) r
  )
  SELECT coalesce(jsonb_agg(q.item ORDER BY q.urgent DESC, q.open DESC, q.created_at), '[]'::jsonb)
  FROM (
    SELECT c.created_at, c.open, 'crisis' = ANY (c.flags) AS urgent, to_jsonb(c) - 'open' || jsonb_build_object(
      'approved', (SELECT count(*) FROM public.community_posts x WHERE x.user_id = c.user_id AND x.status = 'approved'),
      'rejected', (SELECT count(*) FROM public.community_posts x WHERE x.user_id = c.user_id AND x.status = 'rejected') + (SELECT count(*) FROM public.community_comments x WHERE x.user_id = c.user_id AND x.status = 'rejected'),
      'banned_until', (SELECT until FROM public.community_bans b WHERE b.user_id = c.user_id AND b.until > now())
    ) AS item
    FROM counted c
    WHERE CASE WHEN p_status = 'reported' THEN c.open > 0 ELSE c.status = p_status END
    ORDER BY urgent DESC, c.open DESC, CASE WHEN p_status IN ('pending', 'reported') THEN c.created_at END, c.created_at DESC
    LIMIT least(greatest(p_limit, 1), 200)
  ) q;
$$;

-- Decides about a post or a comment, and closes its reports.
CREATE OR REPLACE FUNCTION public.community_moderate(p_target text, p_id uuid, p_status text, p_admin uuid, p_note text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE author uuid;
BEGIN
  IF p_status NOT IN ('approved', 'rejected') THEN RAISE EXCEPTION 'community_invalid'; END IF;
  IF p_target = 'post' THEN
    UPDATE public.community_posts SET status = p_status, review_note = p_note, reviewed_by = p_admin, reviewed_at = now() WHERE id = p_id RETURNING user_id INTO author;
    UPDATE public.community_reports SET resolved_at = now() WHERE post_id = p_id AND resolved_at IS NULL;
  ELSIF p_target = 'comment' THEN
    UPDATE public.community_comments SET status = p_status, review_note = p_note, reviewed_by = p_admin, reviewed_at = now() WHERE id = p_id RETURNING user_id INTO author;
    UPDATE public.community_reports SET resolved_at = now() WHERE comment_id = p_id AND resolved_at IS NULL;
  END IF;
  RETURN author;
END $$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'community_feed(uuid, text, integer, integer, uuid)', 'community_thread(uuid, uuid)', 'community_queue(text, integer)', 'community_moderate(text, uuid, text, uuid, text)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
END $$;
NOTIFY pgrst, 'reload schema';

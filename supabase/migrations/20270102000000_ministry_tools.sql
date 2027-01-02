-- 20270102000000_ministry_tools.sql
-- Idempotent. Run by hand in the Supabase SQL editor, after 20261229000000_community.sql. Safe to re-run.
--
--   1. class_rooms: the class register of a servant (roster, attendance, visits…), shared only with the servants the owner names.
--   2. Church forms: a status and a note on every answer, and the right to delete one, for the owner and the supervisors.
--   3. Saraha: a name when the sender wants one, answers shown in public, private answers for the sender, blocked senders.
--   4. Community: members hide members; everything an admin decides is written down.
--
-- The site works without it: the class then lives on the device only, and the other new controls stay hidden.
BEGIN;

-- 1. Classes ----------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.class_rooms (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  servants    text[] NOT NULL DEFAULT '{}' CHECK (coalesce(array_length(servants, 1), 0) <= 20),
  data        jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(data) = 'object' AND octet_length(data::text) <= 1500000),
  version     integer NOT NULL DEFAULT 1,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS class_rooms_owner_idx ON public.class_rooms (owner_id);
CREATE INDEX IF NOT EXISTS class_rooms_servants_idx ON public.class_rooms USING gin (servants);
ALTER TABLE public.class_rooms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.class_rooms FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.class_rooms TO authenticated;
GRANT INSERT (id, name, servants, data) ON public.class_rooms TO authenticated;
GRANT UPDATE (name, servants, data) ON public.class_rooms TO authenticated;
GRANT ALL ON public.class_rooms TO service_role;

DROP POLICY IF EXISTS "Class: owner and named servants read" ON public.class_rooms;
CREATE POLICY "Class: owner and named servants read" ON public.class_rooms FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR lower(auth.jwt() ->> 'email') = ANY (servants));
DROP POLICY IF EXISTS "Class: a servant opens a class" ON public.class_rooms;
CREATE POLICY "Class: a servant opens a class" ON public.class_rooms FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
DROP POLICY IF EXISTS "Class: owner and named servants write" ON public.class_rooms;
CREATE POLICY "Class: owner and named servants write" ON public.class_rooms FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR lower(auth.jwt() ->> 'email') = ANY (servants))
  WITH CHECK (owner_id = auth.uid() OR lower(auth.jwt() ->> 'email') = ANY (servants));
DROP POLICY IF EXISTS "Class: the owner deletes" ON public.class_rooms;
CREATE POLICY "Class: the owner deletes" ON public.class_rooms FOR DELETE TO authenticated USING (owner_id = auth.uid());

-- Every save raises the version (the page sends the version it read, so nobody writes over somebody else), and only the
-- owner renames the class or chooses its servants.
CREATE OR REPLACE FUNCTION public.class_rooms_before_write() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF (SELECT count(*) FROM public.class_rooms WHERE owner_id = NEW.owner_id) >= 20 THEN
      RAISE EXCEPTION 'quota_total' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;
  IF auth.uid() IS DISTINCT FROM OLD.owner_id THEN
    NEW.name := OLD.name;
    NEW.servants := OLD.servants;
  END IF;
  NEW.owner_id := OLD.owner_id;
  NEW.version := OLD.version + 1;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS class_rooms_write ON public.class_rooms;
CREATE TRIGGER class_rooms_write BEFORE INSERT OR UPDATE ON public.class_rooms FOR EACH ROW EXECUTE FUNCTION public.class_rooms_before_write();

-- 2. Church forms -----------------------------------------------------------------------------------
ALTER TABLE public.church_form_responses ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'new';
ALTER TABLE public.church_form_responses ADD COLUMN IF NOT EXISTS note text;
DO $$ BEGIN
  ALTER TABLE public.church_form_responses ADD CONSTRAINT church_form_responses_status
    CHECK (status IN ('new', 'seen', 'accepted', 'waiting', 'declined') AND char_length(coalesce(note, '')) <= 500);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS church_form_responses_form_date_idx ON public.church_form_responses (form_id, submitted_at DESC);

CREATE OR REPLACE FUNCTION public.can_manage_church_form(p_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.church_forms
    WHERE id = p_id AND (user_id = auth.uid() OR lower(auth.jwt() ->> 'email') = ANY (admin_collaborators)));
$$;
REVOKE ALL ON FUNCTION public.can_manage_church_form(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_church_form(uuid) TO authenticated;

-- Whoever answers decides neither the status nor the note.
CREATE OR REPLACE FUNCTION public.church_form_response_defaults() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.status := 'new';
  NEW.note := NULL;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS church_form_responses_defaults ON public.church_form_responses;
CREATE TRIGGER church_form_responses_defaults BEFORE INSERT ON public.church_form_responses FOR EACH ROW EXECUTE FUNCTION public.church_form_response_defaults();

REVOKE UPDATE ON public.church_form_responses FROM anon, authenticated;
GRANT UPDATE (status, note) ON public.church_form_responses TO authenticated;
GRANT DELETE ON public.church_form_responses TO authenticated;
DROP POLICY IF EXISTS "Form creators and admins mark responses" ON public.church_form_responses;
CREATE POLICY "Form creators and admins mark responses" ON public.church_form_responses FOR UPDATE TO authenticated
  USING (public.can_manage_church_form(form_id)) WITH CHECK (public.can_manage_church_form(form_id));
DROP POLICY IF EXISTS "Form creators and admins delete responses" ON public.church_form_responses;
CREATE POLICY "Form creators and admins delete responses" ON public.church_form_responses FOR DELETE TO authenticated
  USING (public.can_manage_church_form(form_id));

-- 3. Saraha -----------------------------------------------------------------------------------------
ALTER TABLE public.saraha_messages ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;
ALTER TABLE public.saraha_messages ADD COLUMN IF NOT EXISTS sender_name text;
ALTER TABLE public.saraha_messages ADD COLUMN IF NOT EXISTS sender_key text;
DO $$ BEGIN
  ALTER TABLE public.saraha_messages ADD CONSTRAINT saraha_messages_sender
    CHECK (char_length(coalesce(sender_name, '')) <= 60 AND char_length(coalesce(sender_key, '')) <= 64);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.saraha_blocks (
  owner_id    uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  sender_key  text NOT NULL CHECK (char_length(sender_key) <= 64),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, sender_key)
);
ALTER TABLE public.saraha_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.saraha_blocks FROM PUBLIC, anon, authenticated;

-- sender_key (a digest of a random number kept on the sender's device) would show which messages come from one person:
-- the owner of the box may block by it, never see it. A reply, and the marks of the inbox, are all that may be changed.
REVOKE SELECT, UPDATE ON public.saraha_messages FROM anon, authenticated;
GRANT SELECT (id, link_id, servant_id, content, is_read, is_archived, reply_text, replied_at, created_at, is_public, sender_name) ON public.saraha_messages TO authenticated;
GRANT UPDATE (is_read, is_archived, reply_text, replied_at, is_public) ON public.saraha_messages TO authenticated;

DROP FUNCTION IF EXISTS public.send_saraha_message(uuid, text);
DROP FUNCTION IF EXISTS public.send_saraha_message(uuid, text, uuid);
CREATE OR REPLACE FUNCTION public.send_saraha_message(p_link_id uuid, p_content text, p_id uuid DEFAULT NULL, p_name text DEFAULT NULL, p_sender text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_owner uuid;
BEGIN
  IF p_content IS NULL OR char_length(btrim(p_content)) < 2 OR char_length(p_content) > 8000 THEN
    RAISE EXCEPTION 'invalid_content' USING ERRCODE = 'P0001';
  END IF;
  SELECT user_id INTO v_owner FROM public.saraha_links WHERE id = p_link_id AND is_active = true;
  IF v_owner IS NULL THEN RETURN false; END IF;
  IF p_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.saraha_messages WHERE id = p_id AND link_id = p_link_id) THEN
    RETURN true;
  END IF;
  -- A blocked sender is not told.
  IF p_sender IS NOT NULL AND EXISTS (SELECT 1 FROM public.saraha_blocks WHERE owner_id = v_owner AND sender_key = p_sender) THEN
    RETURN true;
  END IF;
  IF (SELECT count(*) FROM public.saraha_messages WHERE link_id = p_link_id AND created_at > now() - interval '10 minutes') >= 60 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.saraha_messages (id, link_id, servant_id, content, is_read, sender_name, sender_key)
  VALUES (coalesce(p_id, gen_random_uuid()), p_link_id, v_owner, p_content, false, nullif(left(btrim(p_name), 60), ''), left(p_sender, 64))
  ON CONFLICT (id) DO NOTHING;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.send_saraha_message(uuid, text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.send_saraha_message(uuid, text, uuid, text, text) TO anon, authenticated;

-- Answers the owner chose to show. Never the sender's name.
CREATE OR REPLACE FUNCTION public.get_public_saraha_answers(p_slug text)
RETURNS TABLE (id uuid, content text, reply_text text, replied_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.id, m.content, m.reply_text, m.replied_at
  FROM public.saraha_messages m JOIN public.saraha_links l ON l.id = m.link_id
  WHERE l.slug = lower(p_slug) AND l.is_active AND m.is_public AND NOT m.is_archived AND m.reply_text IS NOT NULL
  ORDER BY m.replied_at DESC NULLS LAST LIMIT 50;
$$;
-- The sender's device knows the random id of its own message, and asks with it for the answer.
CREATE OR REPLACE FUNCTION public.get_saraha_replies(p_ids uuid[])
RETURNS TABLE (id uuid, reply_text text, replied_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.id, m.reply_text, m.replied_at FROM public.saraha_messages m
  WHERE m.id = ANY (p_ids[1:30]) AND m.reply_text IS NOT NULL;
$$;
CREATE OR REPLACE FUNCTION public.block_saraha_sender(p_message uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_key text;
BEGIN
  SELECT sender_key INTO v_key FROM public.saraha_messages WHERE id = p_message AND servant_id = auth.uid();
  IF v_key IS NULL THEN RETURN false; END IF;
  INSERT INTO public.saraha_blocks (owner_id, sender_key) VALUES (auth.uid(), v_key) ON CONFLICT DO NOTHING;
  RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.unblock_saraha_senders() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE n integer;
BEGIN
  DELETE FROM public.saraha_blocks WHERE owner_id = auth.uid();
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.get_public_saraha_answers(text), public.get_saraha_replies(uuid[]), public.block_saraha_sender(uuid), public.unblock_saraha_senders() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_public_saraha_answers(text), public.get_saraha_replies(uuid[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.block_saraha_sender(uuid), public.unblock_saraha_senders() TO authenticated;

-- 4. Community --------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.community_mutes (
  user_id     uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  muted_id    uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, muted_id),
  CHECK (user_id <> muted_id)
);
-- Kept after the post or the member is gone: no foreign keys.
CREATE TABLE IF NOT EXISTS public.community_audit (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id    uuid,
  action      text NOT NULL CHECK (action IN ('approved', 'rejected', 'deleted', 'banned', 'unbanned')),
  target      text CHECK (target IN ('post', 'comment', 'member')),
  target_id   uuid,
  member_id   uuid,
  excerpt     text CHECK (char_length(excerpt) <= 200),
  note        text CHECK (char_length(note) <= 300),
  created_at  timestamptz NOT NULL DEFAULT now()
);
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['community_mutes', 'community_audit'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
END $$;
GRANT ALL ON public.community_mutes TO service_role;
-- The log is only added to and read, also by the site itself.
REVOKE ALL ON public.community_audit FROM service_role;
GRANT SELECT, INSERT ON public.community_audit TO service_role;

CREATE OR REPLACE FUNCTION public.community_feed(p_viewer uuid, p_kind text DEFAULT NULL, p_limit integer DEFAULT 10, p_offset integer DEFAULT 0, p_post uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH visible AS (
    SELECT * FROM public.community_posts
    WHERE (status = 'approved' OR user_id = p_viewer) AND (p_kind IS NULL OR kind = p_kind) AND (p_post IS NULL OR id = p_post)
      AND NOT EXISTS (SELECT 1 FROM public.community_mutes m WHERE m.user_id = p_viewer AND m.muted_id = community_posts.user_id)
  ), page AS (
    SELECT * FROM visible ORDER BY created_at DESC, id LIMIT least(greatest(p_limit, 1), 50) OFFSET greatest(p_offset, 0)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM visible),
    'muted', (SELECT count(*) FROM public.community_mutes m WHERE m.user_id = p_viewer),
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
      AND NOT EXISTS (SELECT 1 FROM public.community_mutes m WHERE m.user_id = p_viewer AND m.muted_id = c.user_id)
    ORDER BY c.created_at, c.id LIMIT 200
  ) c;
$$;
-- Hides whoever wrote this from the viewer. True also for one's own text: nothing is given away.
CREATE OR REPLACE FUNCTION public.community_mute(p_viewer uuid, p_target text, p_id uuid) RETURNS boolean
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE author uuid;
BEGIN
  IF p_target = 'post' THEN SELECT user_id INTO author FROM public.community_posts WHERE id = p_id AND status = 'approved';
  ELSE SELECT user_id INTO author FROM public.community_comments WHERE id = p_id AND status = 'approved'; END IF;
  IF author IS NULL THEN RETURN false; END IF;
  IF author <> p_viewer THEN INSERT INTO public.community_mutes (user_id, muted_id) VALUES (p_viewer, author) ON CONFLICT DO NOTHING; END IF;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.community_mute(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.community_mute(uuid, text, uuid) TO service_role;

-- ── Lesson notes: each account its own ──────────────────────────────────────────────────────────────────────────────
-- The table was made in the dashboard. Whatever rules it has are replaced by one: nobody reads or writes another's notes.
DO $$
DECLARE rule record;
BEGIN
  IF to_regclass('public.lesson_notes') IS NULL THEN RETURN; END IF;
  FOR rule IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'lesson_notes' LOOP
    EXECUTE format('DROP POLICY %I ON public.lesson_notes', rule.policyname);
  END LOOP;
  ALTER TABLE public.lesson_notes ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "lesson_notes: owner" ON public.lesson_notes FOR ALL TO authenticated USING (user_id::text = (SELECT auth.uid())::text) WITH CHECK (user_id::text = (SELECT auth.uid())::text);
  REVOKE ALL ON public.lesson_notes FROM anon;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.lesson_notes TO authenticated;
END $$;

COMMIT;
NOTIFY pgrst, 'reload schema';

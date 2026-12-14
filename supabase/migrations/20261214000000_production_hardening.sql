-- 20261214000000_production_hardening.sql
-- Idempotent. Run by hand in the Supabase SQL editor (see req.md). Safe to re-run.
--
-- Fixes / defends:
--   * church_forms readable table-wide by anon (leaked collaborator e-mails, owner ids)
--   * saraha_links readable table-wide by anon (leaked owner ids, slug enumeration)
--   * saraha_messages: anon could insert with ANY servant_id (inbox injection) and flood inboxes
--   * quizzes: INSERT WITH CHECK (true) -> unlimited spam by anyone holding the anon key
--   * unbounded text/jsonb sizes on user-generated rows

-- ---------------------------------------------------------------------------
-- 1. profiles: bounded display name. (The theme colours the settings page used to select are a
--    per-device localStorage preference; the query no longer asks for non-existent columns.)
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_full_name_len
    CHECK (full_name IS NULL OR char_length(full_name) <= 120);
EXCEPTION WHEN duplicate_object OR undefined_column OR check_violation THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- 2. church_forms / church_form_responses
-- ---------------------------------------------------------------------------
-- No more table-wide public SELECT: visitors read ONE form by id through this function, which
-- returns only public columns.
DROP POLICY IF EXISTS "Anyone can view active forms to submit" ON public.church_forms;
DROP POLICY IF EXISTS "Creators and collaborators can manage forms" ON public.church_forms;

DROP POLICY IF EXISTS "Owners and collaborators read forms" ON public.church_forms;
CREATE POLICY "Owners and collaborators read forms" ON public.church_forms FOR SELECT
  USING (auth.uid() = user_id OR lower(auth.jwt() ->> 'email') = ANY (admin_collaborators));
DROP POLICY IF EXISTS "Owners create forms" ON public.church_forms;
CREATE POLICY "Owners create forms" ON public.church_forms FOR INSERT
  WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Owners update forms" ON public.church_forms;
CREATE POLICY "Owners update forms" ON public.church_forms FOR UPDATE
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Owners delete forms" ON public.church_forms;
CREATE POLICY "Owners delete forms" ON public.church_forms FOR DELETE
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.get_public_church_form(p_id uuid)
RETURNS TABLE (id uuid, title text, description text, fields jsonb, is_active boolean, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT f.id, f.title, f.description, f.fields, f.is_active, f.created_at
  FROM public.church_forms f WHERE f.id = p_id;
$$;
REVOKE ALL ON FUNCTION public.get_public_church_form(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.get_public_church_form(uuid) TO anon, authenticated;

-- RLS sub-queries run as the caller; with no public SELECT on church_forms the response-insert
-- check needs a definer helper.
CREATE OR REPLACE FUNCTION public.church_form_is_active(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.church_forms WHERE id = p_id AND is_active = true);
$$;
REVOKE ALL ON FUNCTION public.church_form_is_active(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.church_form_is_active(uuid) TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can submit response to active form" ON public.church_form_responses;
CREATE POLICY "Anyone can submit response to active form" ON public.church_form_responses FOR INSERT
  WITH CHECK (public.church_form_is_active(form_id));

DO $$ BEGIN
  ALTER TABLE public.church_forms ADD CONSTRAINT church_forms_sizes CHECK (
    char_length(title) <= 200 AND char_length(coalesce(description, '')) <= 2000
    AND pg_column_size(fields) <= 65536 AND coalesce(array_length(admin_collaborators, 1), 0) <= 20);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.church_form_responses ADD CONSTRAINT church_form_responses_size
    CHECK (pg_column_size(responses) <= 131072);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Quotas enforced in the database (the API checks too, but the anon key reaches PostgREST directly).
CREATE OR REPLACE FUNCTION public.enforce_church_form_quota() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.church_forms
      WHERE user_id = NEW.user_id AND created_at > now() - interval '1 day') >= 15 THEN
    RAISE EXCEPTION 'quota_daily' USING ERRCODE = 'P0001';
  END IF;
  IF (SELECT count(*) FROM public.church_forms WHERE user_id = NEW.user_id) >= 300 THEN
    RAISE EXCEPTION 'quota_total' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS church_forms_quota ON public.church_forms;
CREATE TRIGGER church_forms_quota BEFORE INSERT ON public.church_forms
  FOR EACH ROW EXECUTE FUNCTION public.enforce_church_form_quota();

CREATE OR REPLACE FUNCTION public.enforce_form_response_flood() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.church_form_responses
      WHERE form_id = NEW.form_id AND submitted_at > now() - interval '1 minute') >= 30 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS church_form_responses_flood ON public.church_form_responses;
CREATE TRIGGER church_form_responses_flood BEFORE INSERT ON public.church_form_responses
  FOR EACH ROW EXECUTE FUNCTION public.enforce_form_response_flood();

-- ---------------------------------------------------------------------------
-- 3. Saraha
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Anyone can view active saraha links by slug" ON public.saraha_links;
DROP POLICY IF EXISTS "Servants can view their own saraha links" ON public.saraha_links;
CREATE POLICY "Servants can view their own saraha links" ON public.saraha_links FOR SELECT
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.get_public_saraha_link(p_slug text)
RETURNS TABLE (id uuid, slug text, title text, description text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT l.id, l.slug, l.title, l.description FROM public.saraha_links l
  WHERE l.slug = lower(p_slug) AND l.is_active = true;
$$;
REVOKE ALL ON FUNCTION public.get_public_saraha_link(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_public_saraha_link(text) TO anon, authenticated;

-- Senders never pick the recipient: it is read from the link. Also a per-link flood limit.
DROP POLICY IF EXISTS "Anyone can anonymously insert messages into active links" ON public.saraha_messages;
CREATE OR REPLACE FUNCTION public.send_saraha_message(p_link_id uuid, p_content text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner uuid;
BEGIN
  IF p_content IS NULL OR char_length(btrim(p_content)) < 2 OR char_length(p_content) > 8000 THEN
    RAISE EXCEPTION 'invalid_content' USING ERRCODE = 'P0001';
  END IF;
  SELECT user_id INTO v_owner FROM public.saraha_links WHERE id = p_link_id AND is_active = true;
  IF v_owner IS NULL THEN RETURN false; END IF;
  IF (SELECT count(*) FROM public.saraha_messages
      WHERE link_id = p_link_id AND created_at > now() - interval '10 minutes') >= 60 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.saraha_messages (link_id, servant_id, content, is_read)
  VALUES (p_link_id, v_owner, p_content, false);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.send_saraha_message(uuid, text) FROM public;
GRANT EXECUTE ON FUNCTION public.send_saraha_message(uuid, text) TO anon, authenticated;

DO $$ BEGIN
  ALTER TABLE public.saraha_messages ADD CONSTRAINT saraha_messages_content_len
    CHECK (char_length(content) <= 8000 AND char_length(coalesce(reply_text, '')) <= 4000);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.saraha_links ADD CONSTRAINT saraha_links_sizes CHECK (
    slug ~ '^[a-z0-9_-]{3,50}$' AND char_length(title) <= 120 AND char_length(coalesce(description, '')) <= 1500);
EXCEPTION WHEN duplicate_object OR check_violation THEN NULL; END $$;

CREATE OR REPLACE FUNCTION public.enforce_saraha_link_quota() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.saraha_links WHERE user_id = NEW.user_id) >= 20 THEN
    RAISE EXCEPTION 'quota_total' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS saraha_links_quota ON public.saraha_links;
CREATE TRIGGER saraha_links_quota BEFORE INSERT ON public.saraha_links
  FOR EACH ROW EXECUTE FUNCTION public.enforce_saraha_link_quota();

-- ---------------------------------------------------------------------------
-- 4. quizzes: creation quotas + honest created_by
-- ---------------------------------------------------------------------------
-- The join code is stored in admin_code (the trigger only fills it when empty). There is no
-- `code` column; clients that filtered on it got HTTP 400.
CREATE INDEX IF NOT EXISTS idx_quizzes_admin_code ON public.quizzes (admin_code);
CREATE INDEX IF NOT EXISTS idx_quizzes_created_by ON public.quizzes (created_by, created_at DESC);

CREATE OR REPLACE FUNCTION public.enforce_quiz_quota() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
  -- created_by must be the real caller (or 'guest' for anonymous visitors).
  NEW.created_by := COALESCE(v_uid::text, 'guest');
  IF jsonb_typeof(NEW.questions) = 'array' AND jsonb_array_length(NEW.questions) > 200 THEN
    RAISE EXCEPTION 'too_many_questions' USING ERRCODE = 'P0001';
  END IF;
  IF pg_column_size(NEW.questions) > 1048576 THEN
    RAISE EXCEPTION 'payload_too_large' USING ERRCODE = 'P0001';
  END IF;
  IF v_uid IS NOT NULL THEN
    IF (SELECT count(*) FROM public.quizzes WHERE created_by = v_uid::text
        AND created_at > now() - interval '1 day') >= 20 THEN
      RAISE EXCEPTION 'quota_daily' USING ERRCODE = 'P0001';
    END IF;
    IF (SELECT count(*) FROM public.quizzes WHERE created_by = v_uid::text
        AND coalesce(is_deleted, false) = false) >= 200 THEN
      RAISE EXCEPTION 'quota_total' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    -- All anonymous visitors share one budget: stops anon-key scripts from bloating the table.
    IF (SELECT count(*) FROM public.quizzes WHERE created_by = 'guest'
        AND created_at > now() - interval '1 hour') >= 60 THEN
      RAISE EXCEPTION 'quota_guest' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS quizzes_quota ON public.quizzes;
CREATE TRIGGER quizzes_quota BEFORE INSERT ON public.quizzes
  FOR EACH ROW EXECUTE FUNCTION public.enforce_quiz_quota();

DO $$ BEGIN
  ALTER TABLE public.quizzes ADD CONSTRAINT quizzes_text_sizes CHECK (
    char_length(coalesce(title, '')) <= 200 AND char_length(coalesce(description, '')) <= 2000);
EXCEPTION WHEN duplicate_object OR check_violation THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- 5. Audit (read-only): public tables WITHOUT row level security. Enabling RLS on a table that
--    has no policies blocks every anon/authenticated read, so this migration does not do it
--    blindly — run the query, then add policies + ENABLE RLS per table.
-- ---------------------------------------------------------------------------
-- SELECT c.relname AS table_without_rls
-- FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
-- WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
-- ORDER BY 1;

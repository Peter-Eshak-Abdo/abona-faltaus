-- Messages written without a connection are sent later from the visitor's device, and may be sent twice when the reply
-- is lost. `p_id` (chosen on the device) makes the second one a no-op. Calls without it work as before.
-- Idempotent: safe to run more than once.
BEGIN;
DROP FUNCTION IF EXISTS public.send_saraha_message(uuid, text);
CREATE OR REPLACE FUNCTION public.send_saraha_message(p_link_id uuid, p_content text, p_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
  IF (SELECT count(*) FROM public.saraha_messages
      WHERE link_id = p_link_id AND created_at > now() - interval '10 minutes') >= 60 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.saraha_messages (id, link_id, servant_id, content, is_read)
  VALUES (coalesce(p_id, gen_random_uuid()), p_link_id, v_owner, p_content, false)
  ON CONFLICT (id) DO NOTHING;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.send_saraha_message(uuid, text, uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.send_saraha_message(uuid, text, uuid) TO anon, authenticated;
COMMIT;
NOTIFY pgrst, 'reload schema';

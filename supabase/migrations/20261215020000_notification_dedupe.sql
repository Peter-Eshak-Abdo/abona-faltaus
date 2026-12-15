-- Exactly-once push notifications (run by hand in the Supabase SQL editor; idempotent).
--
-- 1. notification_sends: the ledger the cron routes claim before sending (lib/notifications/send.ts).
--    Its primary key is the slot key ("verse:2026-12-15:morning"), so a second scheduler, a retried
--    request or a manual run for the same slot cannot send again.
-- 2. push_subscriptions: one row per device and one device per OneSignal subscription
--    (POST /api/push/subscription). A device that re-subscribes replaces its row instead of adding one.
-- Both tables are service-role only: RLS on, no policies, no grants to anon/authenticated.

CREATE TABLE IF NOT EXISTS public.notification_sends (
  key          text PRIMARY KEY,
  kind         text NOT NULL,
  status       text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending', 'sent')),
  onesignal_id text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  sent_at      timestamptz
);
CREATE INDEX IF NOT EXISTS notification_sends_created_at_idx ON public.notification_sends (created_at);
ALTER TABLE public.notification_sends ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_sends FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  device_id       uuid PRIMARY KEY,
  subscription_id uuid NOT NULL,
  user_id         uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  platform        text,
  standalone      boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_seen_at    timestamptz NOT NULL DEFAULT now()
);

-- If the table existed without the constraint, keep the newest row per subscription first.
DELETE FROM public.push_subscriptions a
USING public.push_subscriptions b
WHERE a.subscription_id = b.subscription_id AND a.last_seen_at < b.last_seen_at;

CREATE UNIQUE INDEX IF NOT EXISTS push_subscriptions_subscription_id_key ON public.push_subscriptions (subscription_id);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_id_idx ON public.push_subscriptions (user_id);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_subscriptions FROM anon, authenticated;

-- Optional housekeeping (e.g. monthly): ledger rows are only needed for a few days.
-- DELETE FROM public.notification_sends WHERE created_at < now() - interval '90 days';

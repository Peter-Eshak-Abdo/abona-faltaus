-- preferred UI locale for cross-device sync (TASK-02)
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS preferred_locale VARCHAR(10) DEFAULT 'ar';

COMMENT ON COLUMN public.profiles.preferred_locale IS 'UI locale: ar | en | cop';

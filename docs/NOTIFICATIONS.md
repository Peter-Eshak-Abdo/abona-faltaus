# Push notifications — exactly once

## Why every notification arrived twice (fixed)

1. **Two handlers showed the same push.** `worker/index.ts` imports OneSignal's service-worker SDK
   (which displays every OneSignal push) *and* had its own `push` listener that displayed every push too.
2. **Two workers fought over the `/` scope.** OneSignal registered `OneSignalSDKWorker.js` while the PWA
   registered `/sw.js`; each registration replaced the other, so subscriptions churned and a device could
   end up with two.
3. **Two schedulers per message.** Vercel cron *and* GitHub Actions call the same routes
   (daily-verse 07:00 + 06:00 UTC, daily-summary 23:00 + 20:00 UTC…), with curl retries on top.
4. **No idempotency.** Nothing stopped a second call from sending again; the "used" flag was written with
   the anon client (blocked by RLS), so even the content repeated.

## How it works now

| Layer | Guarantee | Code |
|---|---|---|
| Service worker | OneSignal payloads (`custom.i`) are shown only by OneSignal's SDK; ours only when the SDK failed to load. Every notification has a deterministic `tag` and `renotify: false`, so a repeat replaces silently. | `lib/push/payload.ts`, `worker/index.ts` |
| One worker | `OneSignal.init({ serviceWorkerPath: "sw.js" })` in production: the app's worker *is* OneSignal's worker. | `lib/push/client.ts` |
| Permission | Asked only from the Settings switch tap (required by iOS); no automatic prompt. iOS outside the Home Screen app, iOS < 16.4 and in-app browsers get guidance instead. | `lib/push/client.ts`, `lib/platform.ts`, `components/push/PushGuidance.tsx` |
| Server ledger | Each send claims a slot key (`verse:2026-12-15:morning`) in `notification_sends` (primary key) before calling OneSignal; a failure releases it for the retry. | `lib/notifications/send.ts`, `lib/notifications/schedule.ts` |
| OneSignal | `idempotency_key` = UUID derived from the slot key (OneSignal drops repeats for 30 days even without the ledger) and `web_push_topic` (a device replaces rather than stacks). | `lib/notifications/send.ts` |
| Devices | `push_subscriptions`: one row per device id, unique `subscription_id`. | `app/api/push/subscription/route.ts` |
| Preferences | Category switches set `verse_enabled` / `mass_enabled` / `confession_enabled`; sends target "tag missing OR true". The newer kinds (`agpeya_enabled`, `occasion_enabled`) go only to "tag = true", so nobody starts receiving something they did not ask for. | `lib/notifications/schedule.ts` |

Proof: `__tests__/lib/notifications.test.ts` loads the real worker with a OneSignal SDK stand-in and
asserts one notification per push, and three concurrent cron calls → one OneSignal request.

## Kinds

| Kind | Route | When (Cairo, winter) | Who |
|---|---|---|---|
| Verse, quote, summary, Mass, confession | existing routes | see `vercel.json` and `.github/workflows/` | everyone who allowed notifications, unless switched off |
| Agpeya reminder | `/api/cron/agpeya` | 06:15 (first hour), 21:00 (compline) | only who switches it on |
| Feast or fast tomorrow | `/api/cron/occasion` | 17:30, on the eve only | only who switches it on |

`.github/workflows/prayer-reminders.yml` calls the last two; it needs the repository secret `CRON_SECRET`.

## Manual setup

- Run `supabase/migrations/20261215020000_notification_dedupe.sql` in the Supabase SQL editor.
- Env: `NEXT_PUBLIC_ONESIGNAL_APP_ID`, `ONESIGNAL_REST_API_KEY`, `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`.
- OneSignal dashboard → Web configuration: keep the site URL; the service worker path is set in code
  (`sw.js`, scope `/`). Leave "Auto resubscribe" on and the slide prompt **off**.
- Both schedulers may stay: the ledger makes the second call a no-op (`{"skipped": "already sent for this slot"}`).

## iPhone / iPad

Web push works only in the Home Screen app (iOS/iPadOS 16.4+), installed from Safari. The install sheet
(`components/PwaManager.tsx`) shows the steps, tells Chrome/Edge/Firefox-on-iOS users to open the link in
Safari, and in-app browsers (Facebook, Instagram, TikTok…) get an "open in browser" banner.

# req.md

## Supabase SQL Editor

1. [تم] Run `supabase/diagnostics/rls_audit.sql`
2. [تم] Run `supabase/migrations/20261206000000_bible_verses_read_only_and_search.sql`
3. [تم] Run:
   ```sql
   alter table public.feedback add column if not exists name text;
   ```
4. [تم] Run this and check that both rows of each pair have the same text:
   ```sql
   select id, book_name, chapter_number, verse_number, plain_text
   from public.bible_verses
   where book_name = '47-Matthew' and chapter_number = 12 and verse_number in (3, 4)
   order by verse_number, id;
   ```
5. [تم] If the texts are identical, run:
   ```sql
   delete from public.bible_verses where id in (28230, 28231);
   create unique index if not exists bible_verses_book_chapter_verse_uniq
     on public.bible_verses (book_name, chapter_number, verse_number);
   ```
6. [تم] Wisdom 13:19 (id 18708, `25-wisdom__deu`): fill the text:
   ```sql
   update public.bible_verses
   set plain_text = '<نص الآية بدون تشكيل>', vocalized_text = '<نص الآية مشكّل>'
   where id = 18708;
   ```
   (Only works from the SQL Editor; the table is read-only for the API.)
7. [تم]quizzes Open results of `rls_audit.sql` queries 1 and 2 and, for each of these tables, make sure RLS is enabled and no row is flagged `⚠`:
   `quizzes`, `quiz_groups`, `game_state`, `quiz_responses`, `answers`, `trashed_quizzes`, `feedback`, `bible_favorites`, `saraha_messages`, `church_form_responses`.
   Send the query 2 output to Claude to get the exact policies for any flagged table. كل الجداول معملها RLS وراجعت كل الجداول ديه ومافيش ولا row فيه `⚠`
8. [تم] Run:
   ```sql
   create unique index if not exists bible_favorites_user_verse_uniq
     on public.bible_favorites (user_id, book_idx, chapter_idx, verse_num);
   ```

## Supabase Dashboard

9. Authentication → Providers → Email → Confirm email = ON.

## Vercel → Project → Settings → Environment Variables

10. Add `CRON_SECRET` = random string, 32+ characters. تمام
11. Add `SUPABASE_SERVICE_ROLE_KEY` = the **Secret key** (`sb_secret_...`) from Supabase → Settings → API Keys (works as-is; the Publishable key `sb_publishable_...` stays in `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
12. Add `NEXT_PUBLIC_SITE_URL` = `https://abona-faltaus.vercel.app` تمام
13. Add `NEXT_PUBLIC_GMAIL` = admin e-mail.موجود اصلا تمام
14. Delete `NEXT_PUBLIC_RECAPTCHA_SECRET_KEY`; rotate the key in Google reCAPTCHA admin; if still needed, add the new one as `RECAPTCHA_SECRET_KEY`. مسحتة تمام
15. Redeploy. تمام

## GitHub → Repo → Settings → Secrets and variables → Actions

16. Add/update `CRON_SECRET` = same value as step 10. تمام

## Key rotation

17. Supabase → Settings → API Keys: create a new Secret key, put it in Vercel `SUPABASE_SERVICE_ROLE_KEY` and `.env.local`, redeploy, then delete the old Secret key. Disable the legacy `anon`/`service_role` JWT keys (Legacy API Keys tab).
18. Rotate `GEMINI_API_KEY`, `REPLICATE_API_TOKEN`, `GROQ_API_KEY`, `ELEVENLABS_API_KEY`, `ONESIGNAL_REST_API_KEY` on the same condition; update Vercel and `.env.local`.

## Git

19. Review the draft PR from `audit/hardening-and-polish` into `main` and merge it.

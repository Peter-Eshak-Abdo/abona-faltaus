# req.md

> **December 2026 audit:** the newest steps (community migration, e-mail settings, one variable to delete) are in
> [`docs/HANDOFF.md`](docs/HANDOFF.md), "What the owner must do". The list below is older.

Steps 1–8, 10, 12–16 from the previous list are done (SQL 1–8, env vars, CRON_SECRET in GitHub).
Remaining, in order:

## 1. Merge

1. GitHub → PR #463 (`audit/hardening-and-polish` → `main`) → wait for the **CI** check to be green → **Merge**.
2. Wait for the Vercel production deploy of `main` to finish.
3. GitHub → Security → Dependabot → check that **0 open alerts** remain (they are all from `functions/package-lock.json` and old `glob`/`minimatch` on `main`; this PR deletes / upgrades both).

## 2. Supabase SQL Editor (right after the deploy)

4. Run the whole file `supabase/migrations/20261207000000_quiz_answer_keys.sql`.
5. Check:
   ```sql
   select count(*) as quizzes_with_answers_in_questions
   from public.quizzes q
   cross join lateral jsonb_array_elements(
     case when jsonb_typeof(q.questions::jsonb) = 'array' then q.questions::jsonb else '[]'::jsonb end
   ) e
   where jsonb_typeof(e) = 'object' and e ? 'correctAnswer';
   ```
   Expected result: `0`.
6. Check:
   ```sql
   select count(*) from public.quiz_answer_keys;
   ```
   Expected result: the number of quizzes that have questions.

## 3. Supabase Dashboard

7. Authentication → Providers → Email → **Confirm email = ON**.

## 4. Vercel → Project → Settings → Environment Variables

8. `SUPABASE_SERVICE_ROLE_KEY` = the **Secret key** (`sb_secret_...`) from Supabase → Settings → API Keys (Production + Preview).
9. Redeploy.

## 5. Key rotation

10. Supabase → Settings → API Keys → create a new **Secret key** → put it in Vercel `SUPABASE_SERVICE_ROLE_KEY` and in `.env.local` → Redeploy → delete the old Secret key.
11. Supabase → Settings → API Keys → **Legacy API Keys** tab → Disable the legacy `anon` / `service_role` JWT keys.
12. Rotate each of these at its provider, then update Vercel + `.env.local`, then Redeploy:
    `GEMINI_API_KEY` (also `GOOGLE_GENERATIVE_AI_API_KEY` if set), `REPLICATE_API_TOKEN`, `GROQ_API_KEY`,
    `ELEVENLABS_API_KEY`, `ONESIGNAL_REST_API_KEY`.

## 6. Git history cleanup (after the merge, when no other PR is open)

13. Install once: `pip install git-filter-repo`
14. From the repo root (Git Bash):
    ```bash
    git checkout main && git pull
    bash scripts/clean-git-history.sh                  # dry run: shows what would be removed
    bash scripts/clean-git-history.sh --apply          # backup bundle + rewrite in a temp mirror
    bash scripts/clean-git-history.sh --apply --push   # type: rewrite
    ```
15. Keep the backup `.bundle` file the script prints.
16. Delete every old local clone and re-clone:
    ```bash
    git clone https://github.com/Peter-Eshak-Abdo/abona-faltaus.git
    ```
17. Optional: GitHub Support → "remove cached views / run GC" for the repository.

## 7. Branch

18. Branch `build-structuer` (1 unmerged commit from 2025-01-28, "add BabaShenoda3 3zat", ~100 MB of mp3):
    - not needed → GitHub → Branches → delete `build-structuer`;
    - needed → upload the mp3 files to Supabase Storage / archive.org and link them, then delete the branch.

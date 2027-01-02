# Production audit, January 2027

Site: https://abona-faltaus.vercel.app. Branch `worktree-global-launch`. Open-source research: `docs/github_research_improvements.md`.
Earlier findings: `AUDIT_REPORT.md`.

## Found and fixed

| # | Where | Problem | Fix |
| --- | --- | --- | --- |
| 1 | Server | The service key set on Vercel is refused by Supabase ("Invalid API key"): community, reviews and quizzes that need it answer 503 | The code tries the other valid key if one is set (`lib/supabaseAdmin.ts`). **The owner should still replace the key**, see below |
| 2 | GitHub Actions | The scheduled notification jobs were stopped by the firewall and still ended green | They reach the site, and fail when nothing was sent |
| 3 | Dependencies | 8 open Dependabot alerts (`glob`, `minimatch`, `ws`) | Patched versions; `npm audit`: 0 |
| 4 | Phones, every page | A notice at the bottom lay on the next button ("Create", "Block", "Save") and swallowed the tap | Notices come from the top on phones, and a tap passes through them |
| 5 | Picture studio | 75–134 points too wide on phones; the preview lay on "Save" and "Share" | Fixed; every page is measured at 320, 360 and 390 |
| 6 | Our own browser tests | They compared with `innerWidth`, which on a phone grows with the overflow: too-wide pages passed | They compare with `clientWidth`; new `scripts/e2e-width.mjs` |
| 7 | Forms | Answers were stored unchecked; no receipt; five answers per connection stopped a class on one Wi-Fi | Checked on the server by type, receipt number, 40 per ten minutes |
| 8 | Question box | No private answer could reach the sender; no blocking; abuse was stored | Answers in private or public, blocking without knowing who, abuse refused, a cry for help answered with people to call |
| 9 | Class coordinator | Names and attendance lived in one browser only | Works offline, kept in the account, shared with named servants, merged without loss |
| 10 | Lesson notebook | A draft could be lost; the table's rules were unknown | Saved at every letter on the device, then in the account; one owner-only rule in the migration |
| 11 | Community | No edit, no way to stop seeing a member, decisions left no trace | Edit (reviewed again), hide a member, an admin log that cannot be changed |
| 12 | Wording | About 250 dead strings in each language | Removed |

## The state of each part

@@RESULTS@@

## What the owner must do

1. **Run `supabase/migrations/20270102000000_ministry_tools.sql`** in the Supabase dashboard (SQL Editor). It may be run twice. Until
   then forms, questions and lessons work as before; sharing a class between servants, the status of form answers, public
   answers, blocking, hiding a member and the admin's log say that they are being prepared.
2. **Replace `SUPABASE_SERVICE_ROLE_KEY` on Vercel** with the current key of the Supabase project, and deploy again.
3. The items still open in `docs/HANDOFF.md` (questions for a priest, mail settings).

## What was not proved

Real push messages and e-mails, a physical iPhone (Safari's engine on Windows was used), and the new database rules on the
live project (they are tested on a local Postgres with the same migrations).

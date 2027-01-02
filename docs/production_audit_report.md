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
| 12 | Our own browser tests | Two checks pressed the wrong one of two equal buttons, one looked at a picture before its font had come | Corrected |
| 13 | Wording | About 250 dead strings in each language | Removed |

## The state of each part

Published 2 January 2027 from commit `d1f4cc3`; what came after it is tests and documents only.

| Part | On the live site | Against the same build here |
| --- | --- | --- |
| Every route, 1440×900, 390×844, 360×800 (`live-sweep`): status, console, failed requests, pictures, width, small controls | 69 routes × 3, clean. Nine visits to the Bible page were first reported for the size of the verse numbers: a false alarm (the whole verse takes the tap), the rule was corrected and the nine repeated | `e2e-smoke` 138/138; `e2e-width` 102 pages × 320/360/390: 0 too wide |
| Studio: 16 templates, 5 sizes, logo on and off, PNG and WebP | 34/34; exports looked at by eye | 34/34 |
| Customizer: order, hide, font, ready-made sets, reset, reload, offline | 18/18 | – |
| Installing: Chrome's verdict, manifest, icons, Android button, iPhone steps | 6/6 | – |
| Offline after one visit, by address and by link | 29/29 | 29/29 Arabic, 29/29 English; "Save all" passes in both |
| Forms, question box, class book (without the new migration) | 10/10, laptop and Android, real accounts | 10/10 |
| The same with the migration, and the lessons | needs the migration | 114/114 |
| Lesson notebook | 14/14, laptop and Android, with a real AI draft (about 22 s) | in the 114 |
| Community: write, wait for review, hidden from others, delete | 5/5, laptop and Android | with approval, comments, reports, hiding a member, log: 54/54 |
| Headers, metadata, sitemap (66 addresses), robots, structured data | present | tested by Jest |
| Colours, contrast and covered text (axe, 3 seasons, light and dark) | – | themes 216/216, flows 16/16, pages 2174/2176, the two (the studio) fixed and repeated: 96/96 |
| Mass, praise book, readings; movement; sound; reviews | – | 130/130; 44/44; 17/17; 36/36 |
| Stories | – | 25/25; next stage 25 on the laptop, 25 on the phone, 21 in Safari's engine (one needed a second run: this computer was out of memory) |

Jest: 1,046 passed, 1 skipped. CI on the pull request is green (types, lint, tests, build, CodeQL).

**Test records.** The live runs used temporary accounts (`e2e-…@example.com`) made and deleted with the project's service key. Afterwards
the tables held exactly what they held before: 28 accounts, none of them ours.

## What the owner must do

1. **Run `supabase/migrations/20270102000000_ministry_tools.sql`** in the Supabase dashboard (SQL Editor). It may be run twice. Until
   then forms, questions and lessons work as before; sharing a class between servants, the status of form answers, public
   answers, blocking, hiding a member and the admin's log say that they are being prepared.
2. **Replace `SUPABASE_SERVICE_ROLE_KEY` on Vercel** with the current key of the Supabase project, and deploy again.
3. The items still open in `docs/HANDOFF.md` (questions for a priest, mail settings).

## What was not proved

Real push messages and e-mails, a physical iPhone (Safari's engine on Windows was used), and the new database rules on the
live project (they are tested on a local Postgres with the same migrations).

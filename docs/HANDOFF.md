# Handoff

For whoever continues, person or AI. Rules and commands: `CLAUDE.md`; how things fit together: `docs/ARCHITECTURE.md`.

## January 2027: the prayer platform

Branch `worktree-orthodox-platform`. Ideas came from the apps in `docs/reference_apps_audit.md`; later plans are in `docs/ROADMAP_LONG_TERM.md`
(milestone "Long-Term Roadmap", #501 to #514, **nothing built**).

| Part | Where | What to know |
| --- | --- | --- |
| Agpeya in three languages | `/agpeya` | Some Coptic parts are missing in the sources; they say so and show the other languages. |
| Hymns that follow the cantor | `/al7an`, and over the slides of `/liturgies` and `/tasbeha` | **The times are estimated by phrase and marked approximate.** A person makes them exact in `/admin/hymns`. |
| Bible: titles, look, highlights, ranges | `/bible` | `docs/BIBLE_TEXTS.md` |
| Sacred drawings | `/studio` | `lib/studio/art.ts` |
| Feedback on every page | site menu, `/admin/feedback` | needs the migration |
| Review before the quiz result | after a group quiz | needs the migration |
| Servants' library and assistant | `/servants/library` | 45 links, all open on 2 January 2027 |
| iPhone | everywhere | tested with Safari's engine and simulated insets, not on a real phone |
| Three home page ideas | `/design-concepts` | the home page has not changed; pictures in `docs/homepage-concepts/` |

Checked on 2 January 2027 (pull request #515; the live site is built from this branch, so **merge it before anything else goes to `main`**):

| Suite | Production build here | Live site |
| --- | --- | --- |
| Jest / type-check / lint / build | 1,143 passed, 1 skipped / 0 / 0 / passed | same commit, CI green |
| `e2e-smoke` laptop, phone | 80/80, 80/80 | 79/79 on the phone; laptop: only the developers' page, which is not there on purpose |
| `e2e-platform` laptop, phone, Safari's engine | passed, with the admin pages on laptop and phone | passed on laptop and phone |
| `e2e-hymns`, `e2e-iphone` | passed | passed |
| `e2e-offline-core`, `-download` (ar, en), `e2e-offline` | 29/29, 27/27 twice, passed | 29/29, 27/27 (ar), passed |
| `e2e-design` pages, themes, flows | 2400/2400, 216/216, 16/16 | |
| `e2e-next-stage` | 25 stories on laptop and phone, 22 in Safari's engine; US-26 and EC-22 were repaired and passed when repeated | |
| `e2e-content`, `-motion`, `-audio`, `-ministry`, `-community`, `-moderation`, `-customize`, user stories | 158, 44, 17, 114, 36, 54, 24, 25: all passed | `-customize` 24/24 |

The live address stops programs with Vercel's own checkpoint (HTTP 429, `x-vercel-mitigated: challenge`): `curl` and the Safari engine of Playwright
do not get in, Chrome does. Run Safari's engine against a local production build.

**The owner must run `supabase/migrations/20270103000000_platform_tools.sql`** in the SQL Editor (it can be run twice). Until then feedback and the quiz
review answer that they are not ready.

## January 2027: studio, customizer, ministry tools

Branch `worktree-global-launch`, pull request #500. Already on the live site (built from the branch), so **merge it before
anything else goes to `main`**: a deployment of the old `main` would take the new pages away.

- What was found, fixed and checked: `docs/production_audit_report.md`. Open source: `docs/github_research_improvements.md`.
- New: `/studio`, `/customize`, `/preparation/view`; rewritten: `/community`, `/saraha`, `/forms`, `/class-coordinator`, `/preparation`.
- The ministry migration (`20270102000000_ministry_tools.sql`) has been run. **The owner must still replace `SUPABASE_SERVICE_ROLE_KEY` on Vercel (the one
  there is refused; the site lives on a second key).**
- After the migration, repeat the live run: `E2E_LIVE=1 BASE_URL=https://abona-faltaus.vercel.app node scripts/e2e-ministry.mjs` with the service
  key in the environment. It makes temporary accounts and removes them. `E2E_ONLY=community` does the community.
- Pull request #499 (`minimatch`) is covered by this branch and can be closed.
- Next: one shared store for the rate limits (#489), more than one moderator (#495), real phones (#496).

# December 2026

Branch `worktree-audit-200`. Security findings one by one: `AUDIT_REPORT.md`, section 11 for this round.

## What was done

| Area | Result |
| --- | --- |
| Dependencies | `npm audit`: 0. The two Dependabot pull requests for `axios` and `es-toolkit` are covered by this branch. |
| Security | Every route read again. Fixed: a quiz's join code opened its answers. Sign-in returns to the page that asked. |
| Readings | New verified table; every day of 2020–2060 complete; Holy Week hours; Great Fast prophecies; Arabic, English, Coptic; any date offline. |
| Mass and praises | The day's books follow the decks' own links: hours, evening incense, blessing of the water, Kneeling prayer, Theotokia, a feast's Psali. |
| Who speaks | About 850 lines were labelled with the wrong speaker, among them the priest's prayers of reconciliation and parts of the Institution. The rules were corrected and the data extracted again. |
| Community | Posts, reflections, prayer requests, comments, "I prayed", reports; filter + admin queue; cries for help answered and mailed first. |
| Verse as a picture | Manuscript, dome and curtain looks; square, portrait and story sizes; one to three languages; logo at the top left. |
| Search engines | Sitemap, robots, sharing pictures and structured data from one route list. |
| Dead connections | The readings come from the device after 4 seconds of silence; every request a reader waits for ends in Retry instead of waiting for ever. |
| Robustness | A deployment without the public Supabase settings still opens. "Liturgies" on the home ring no longer lies under another section. |
| Speed | About 155 KB less per page, no jumping while the Agpeya and the Bible load. Text on slow phones is still late (#497). |
| Agpeya | Opens on the hour of the visitor's clock, by the same rule as the home page, and never shows another hour first. |
| Documents | 200 edge cases and 200 stories, each tied to an existing check by a test. |

## What the owner must do

1. **Run `supabase/migrations/20261229000000_community.sql`** in the Supabase dashboard (SQL Editor). Until then the
   community page says that it is not ready. It can be run twice.
2. Check that `SUPABASE_SERVICE_ROLE_KEY` is set in Vercel: the community and the forms need it.
3. Set `NOTIFY_EMAIL` and `RESEND_API_KEY` (or SMTP) in Vercel to receive e-mails about new and urgent posts.
4. Remove `NEXT_PUBLIC_RECAPTCHA_SECRET_KEY` from `.env.local`, and from Vercel if it is there. No code reads it, and the prefix would
   publish it. If it is a real secret, make a new one.
5. Show the questions below to a priest.

## Questions for a priest

The sources are silent or disagree. The app does what the second column says.

| Question | Now |
| --- | --- |
| Is the Kiahk praise (seven and four) sung on the paramoun of the Nativity? | Its Mass and incense have their own decks; the praise is the ordinary one of the weekday. |
| The feast of the Cross on 10 Baramhat always falls in the Great Fast: which rite and praise? | Prayers and praise of the Great Fast; the readings are those of the Cross. |
| Which Psali for the feast of the Apostles? | None: the praise is the ordinary one of the weekday (the decks have no Psali for it). |
| Agpeya: the English of the Veil's litanies, its absolution and the introduction was written by this site from the Arabic | Shown; please correct it. |
| Agpeya: Coptic that the sources did not have | The line says that the Coptic is missing. |
| Hymns: the English of Ni Savev, Pi Nishti, Alleluia, Omonogenes, Oukatichesis and Tenen was written by this site | Shown; please correct it. |
| Hymns: the Coptic in Arabic letters of some lines was made by rule from the Coptic | Shown; someone who knows the hymns should hear it. |
| Omonogenes: the spaces between words were corrected | The letters did not change. |
| The introduction to the homily names سيفيريانوس where others read ساويرس | As in the source. |
| Four days on which the lectionaries differ | See the table at the end of `docs/KATAMEROS.md`. |

## Checks

`npm run type-check`, `npm run lint`, `npm test` and `npm run build` pass. The browser suites, against a production build:

| Suite | Laptop | Phone |
| --- | --- | --- |
| `e2e-smoke` (no console message, failed request or CSP violation) | 60/60 pages | 60/60 pages |
| `e2e-user-stories` | 25/25 | 25/25 |
| `e2e-next-stage` | 25/25 | 25/25, Safari's engine 22/22 |
| `e2e-design` (overflow, covered text, axe; three seasons, light and dark) | 2016/2016 pages, 216/216 themes, 16/16 flows | in the same totals |
| `e2e-content` (Mass, praise book, readings of key days; verse picture) | 73/73 | 73/73 |
| `e2e-motion` | 22/22 | 22/22 |
| `e2e-audio` | 9/9 | 8/8 |
| `e2e-community`, `e2e-moderation` | 18/18, 23/23 | 18/18, 23/23 |
| `e2e-offline`, `e2e-offline-core` (ar, en), `e2e-offline-download` (ar, en) | passed, 21/21 twice, 27/27 twice | |
| `ux-audit` (axe serious and critical, dead links) | 0 on 37 routes | 0 on 37 routes |

Jest: 967 passed, 1 skipped. `npm audit`: 0.

What these runs cannot prove: the real Supabase project (policies are tested on a local Postgres), real e-mails and pushes,
real AI answers (mocked), a physical iPhone (Safari's engine on Windows was used).

## Backlog

Each has an issue on GitHub:

| Issue | Topic |
| --- | --- |
| #492 | Questions for a priest |
| #489 | Rate limits in one shared store |
| #491 | Quiz writes behind route handlers |
| #496 | Real phones: push, install, sound, offline |
| #497 | Text sooner on slow phones (numbers inside) |
| #493 | English text of the prayers |
| #495 | More than one moderator; tell the author the decision |
| #490 | CSP without `'unsafe-inline'` |
| #494 | Interface in Coptic |

## Next steps, in order

1. Review the pull request and merge it; let CI finish.
2. Do the five things above; then post in the community from a second account and approve it at `/admin/community`.
3. Open `/liturgies` and `/tasbeha` for the coming Sunday beside a printed book, with someone who serves.
4. Take the first backlog item.

## Tips

- Browser suites need test doubles for AI, mail and the community tables; the exact lines are in `CLAUDE.md` and at the head of each script.
- Run the suites one at a time on a computer with 8 GB of memory (two or three side by side with more). A build without `NEXT_PUBLIC_SUPABASE_URL` makes them fail everywhere.
- To renew the prayers from new slides: extract with `ELNOZHA_OUT`, compare, read the changes, then replace. Old `.ppt` files need LibreOffice.

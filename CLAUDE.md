@AGENTS.md

# Abouna Faltaous — project guide for Claude

Coptic Orthodox web app (Bible, hymns, liturgies, readings, synaxarium, quizzes, AI chat). Arabic-first (RTL),
also English and Coptic. Deployed on Vercel; data/auth on Supabase.

## Stack
Next.js **16** (App Router, **webpack** build because of the PWA plugin) · React 19 · TypeScript 6 (strict) ·
Tailwind 4 + shadcn/Radix · next-intl 4 · Supabase (`@supabase/ssr`, `supabase-js`) · Vercel AI SDK + Gemini ·
OneSignal push · `@ducanh2912/next-pwa` (Workbox) · Jest 30 · ESLint 9 (flat config).

> Next 16 has breaking changes. Read `node_modules/next/dist/docs/` before touching framework APIs.
> Example already hit: `middleware.ts` is **deprecated → `proxy.ts`** (export `proxy`).

## Commands
```bash
npm run dev            # turbopack dev server
npm run build          # next build --webpack; needs NEXT_PUBLIC_SUPABASE_URL and …_ANON_KEY for sign-in to work
npm start              # serve production build
npm run type-check     # tsc --noEmit            (must be 0 errors)
npm run lint           # eslint . --max-warnings 0 (whole repo; ANY warning fails CI)
npm test               # jest                    (__tests__/**.test.ts)
npm run routes:layouts # regenerate per-route metadata layouts after editing lib/route-metadata.ts
BASE_URL=http://localhost:3100 node scripts/e2e-smoke.mjs   # strict headless-Chrome sweep (see below)
```
Install with `npm install --legacy-peer-deps` using **npm 11** (the lockfile's range-scoped overrides resolve
differently on npm 10; CI runs Node 24 + npm 11). `predev`/`prebuild` generate `public/bible-json/chunks/`.

E2E is strict: it fails on any console error **or warning**, page error, failed request (incl. `/api`), CSP
violation, missing media, page without `<h1>`, duplicate `<title>`. Env: `E2E_ROUTES`, `E2E_VIEWPORTS`,
`E2E_NO_CLICKS`, `E2E_OUT` (in Git Bash prefix with `MSYS_NO_PATHCONV=1` when passing `/route` values).

Next-stage stories (US-26…US-50, EC-22; Chromium + the Safari engine, AI answers mocked; reads
`NEXT_PUBLIC_SUPABASE_URL` from the environment):
```bash
NODE_OPTIONS="--import ./scripts/e2e-mock-ai.mjs" GOOGLE_GENERATIVE_AI_API_KEY=test AZURE_SPEECH_KEY=test AZURE_SPEECH_REGION=test npx next start -p 3100
E2E_ENGINE=desktop|mobile|webkit node scripts/e2e-next-stage.mjs   # webkit: npx playwright-core install webkit
node scripts/e2e-design.mjs [pages|themes|flows]   # laptop + Android: overflow, covered text, axe in 3 seasons, main flows
node scripts/e2e-motion.mjs             # back transition, scroll, eagle (E2E_VIEWPORT=laptop|android)
node scripts/e2e-offline-download.mjs   # Settings → Save all → offline cold start of every core page (E2E_LOCALE=en-US)
node scripts/e2e-community.mjs          # reviews, reports, owner e-mails (needs the test doubles; see its header)
node scripts/e2e-moderation.mjs         # community posts, comments, queue, crisis help (same test doubles)
node scripts/e2e-content.mjs            # Mass, praise book and readings of 26 key days + the verse picture
node scripts/e2e-ministry.mjs           # forms, question box, class book, lesson notebook (real migrations on PGlite behind the server)
node scripts/e2e-customize.mjs          # the visitor's layout and the installable app (writes nothing: also for the live site)
node scripts/e2e-platform.mjs           # feedback on every page, quiz review, servants' library, home page ideas (E2E_ONLY=words of a story)
node scripts/e2e-hymns.mjs              # words that follow the cantor, languages, hymns over the slides of the Mass and praise
node scripts/e2e-iphone.mjs             # notch, clock, install steps, full storage (insets set through CDP)
node scripts/concept-shots.mjs          # the pictures of /design-concepts (docs/homepage-concepts + gallery)
node scripts/e2e-width.mjs              # every page at 320/360/390: compare with clientWidth, innerWidth grows with the overflow
node scripts/perf-phone.mjs             # LCP / CLS / weight of the main pages on a slow phone
```

## Layout
- `app/[locale]/**` pages. Locales `ar` (default, **no URL prefix**), `en`, `cop` (`localePrefix: "as-needed"`;
  `/ar/x` 307-redirects to `/x`). `i18n/routing.ts` is the source of truth; strings in `messages/*.json`.
- `app/api/**` route handlers. `proxy.ts` = i18n routing + Supabase session refresh (API routes are excluded).
- `lib/` domain + infra: `api-guard.ts` (rate limit, body cap, cron auth, safe redirect), `api-helpers.ts`
  (`isAdminUser`, `withErrorHandling`), `rate-limit.ts`, `arabic-search.ts`, `sanitize-html.ts`,
  `feedback-privacy.ts`, `supabase.ts` (browser/anon singleton), `supabase/server.ts` (cookie client),
  `supabaseAdmin.ts` (service role, **server only**), `bible-utils.ts`, coptic calendar/readings engines.
- Bible: `public/bible-json/*.json` are the sources; `scripts/build-bible-chunks.mjs` (prebuild, git-ignored output)
  splits them into per-book chunks. `lib/bible-utils.ts` loads a skeleton + one book (`loadBibleSkeleton`,
  `loadBibleBook`), the whole Bible only for search, and falls back to Supabase. Book **indices** (favorites,
  last-read) follow the skeleton order.
- Liturgies: `public/liturgy-data` (387 parish decks) + `lib/liturgies/books.ts`, which composes the day's Mass and praise
  book from the decks' own links. Speakers (priest/deacon/people) are derived by `scripts/liturgy/structure.mjs`: change the
  rule and extract again (`ELNOZHA_OUT` to compare first), never edit a role in the JSON. Schemas: `docs/ARCHITECTURE.md`.
- Readings: `public/data/katameros.json` (references) + `lib/katameros/*` (rules, words from our Bibles); `docs/KATAMEROS.md`.
- Community: `lib/community/*`, `/api/community`, `/admin/community`; posts wait for the admin, `moderate()` blocks or flags,
  a cry for help is never blocked. The words are tested against the whole Bible.
- Picture studio: `lib/studio/{design,draw}.ts` (canvas; 16 templates, five sizes, logo on/off) + `components/studio/`; page `/studio`, dialog
  `StudioDialog` from a verse, a saying or an answered question. `lib/verse-card.ts` keeps the text types.
- Site layout: `lib/layout-prefs.ts` (order, shortcuts, look per section; boot script before paint) + `/customize` (`@dnd-kit`, there only).
- Ministry tools: `lib/church-forms.ts` + `components/forms/` (`/api/forms`), `lib/saraha.ts` + `components/saraha/` (`/api/saraha`),
  `lib/class-room.ts` + `components/class-room/` (`/api/class-rooms`; local first, merged record by record on a 409), `lib/lessons.ts` +
  `components/lessons/` (local first, `lesson_notes` under RLS from the browser; a shared lesson travels in the address's fragment).
  Names of children and private questions: never the service role on these routes (tests), never in analytics or logs.
- Agpeya: `public/data/agpeya` (ar + en + cop), `lib/agpeya-data.ts`, `lib/agpeya-hours.ts`, line under line; sources and open questions in `docs/HANDOFF.md`.
- Hymns: `public/data/hymns.json` (rows cop / copAr / ar / en), `hymn-timings.json` (seconds per phrase, `exact: false` until a person taps them in
  `/admin/hymns`; table `hymn_timings` overrides), `lib/hymns.ts`, `components/hymns/`; the overlay on the slides finds its hymn by the words.
- Bible titles: `public/data/bible-headings/*.json` ← `npm run bible:headings`. Studio drawings: `lib/studio/art.ts` (own SVG paths).
- Feedback from any page: `FeedbackButton` inside `SiteMenu` (`openFeedback()`), `/api/site-feedback`, `/admin/feedback`, `lib/site-feedback.ts`.
- Quiz review before the result: `lib/quiz-review.ts`, `/api/quizzes/[quizId]/review`, RPC `apply_quiz_review` (every change is kept).
- Servants' library: `lib/servant-library.ts` (links; `npm run library:check` opens them all), `lib/servant-prompts.ts`, `/api/servants/assistant`.
- iPhone: `h-app`/`min-h-app` instead of `100vh`, insets in `globals.css`; sound is unlocked by `lib/audio/first-tap.ts`; a full device fires
  `STORAGE_FULL` (`lib/storage-guard.ts`), `setItem` does not throw.
- `/design-concepts`: three ideas for the home page (`components/concepts/`, CSS modules on purpose: each has its own palette). Not linked from the home page.
- `docs/EDGE_CASES_200.md` and `docs/USER_STORIES_200.md` name the test behind each row; rename a test ⇒ update them.
- Per-route SEO: `lib/route-metadata.ts` (title/description/canonical/noindex/sr-only h1) → generated
  `app/[locale]/**/layout.tsx`. New page ⇒ add it there and run `npm run routes:layouts`. The same list feeds
  `app/sitemap.ts` and `app/robots.ts` (next-sitemap is gone); JSON-LD: `lib/structured-data.ts`.
- Client state helpers: `lib/use-stored-state.ts` (`useStoredState` for localStorage, `useIsClient`,
  `useOnlineStatus`), `lib/kv-store.ts` (lazy localforage — never import `localforage` directly: on Node 25+ its
  SSR probe of `localStorage` prints a warning).
- Resilience helpers: `lib/use-draft.ts` (form text that survives a reload), `lib/exam-run.ts` (exam in progress, per
  tab), `lib/fetch-timeout.ts` (every request a reader waits for; a test refuses a bare `fetch` in pages and components), `lib/share.ts` (share or copy), `components/LoadFailed.tsx` (failure + Retry; never show
  "nothing found" for a failed request). Error toasts go through `serverMessage` so no technical text reaches the user.
- UI shell: `components/shell/*` (`PageHeader` = the page's `<h1>` + back + actions + site menu, `PageShell`, `SurfaceCard`,
  `PillTabs`, `Modal`, `EmptyState`/`ErrorState`); rules in `docs/design-system.md`. Every route needs a `loading.tsx`
  (`PageSkeleton`); waits with no known shape use `<CopticLoader />`. No fixed Tailwind palette classes (a test fails).
- Preferences: `lib/preferences.ts` (keys, boot script before paint) + `usePreferences()`; `lib/preference-sync.ts` carries
  them in the account's auth metadata (no table). Sections and info links: `lib/site-sections.ts`.
- Bible page: `lib/bible-reader.ts` (Arabic order; texts ar/en/cop in any combination, paired by verse number; sources in `docs/BIBLE_TEXTS.md`). `/chat` and `/icon-generator` share
  `components/chat/AssistantPage.tsx`. Offline status/download per section: `lib/offline-library.ts`.
- Info pages: texts in `lib/legal-docs.json` and `lib/info-docs.json` (ar + en, same structure; tested).
- AI: every Gemini call goes through `lib/ai/model-router.ts` (model lists per task, failover, circuit breaker; see
  `docs/AI_MODEL_ROUTER.md`). Never name a model in a route. Read-aloud: `lib/tts/providers.ts` tries Azure Speech
  (`AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION`), Edge (403 since 2026), Gemini speech, Google Translate; then
  `lib/audio/tts-player.ts` uses the device's voice. Never route cross-site audio through Web Audio: without CORS
  headers (the R2 hymns) browsers play silence. `node scripts/e2e-audio.mjs` checks that every player sounds.
- Offline: `worker/index.ts` owns every navigation (next-pwa has no page rule) and `lib/offline/pages.ts` decides which saved
  page answers an address; a new core page goes in `CORE_PAGES`. Changes made without a connection go through `sendOrQueue`
  (`lib/offline/background-sync.ts`, IndexedDB outbox, sync tag `abona-faltaus-sync`); the route must accept a repeated
  `Idempotency-Key`. Account changes from the outbox: `/api/account`.
- Back: `lib/navigation/history.ts` (where Back goes) + `lib/navigation/back-transition.ts` (View Transition for the button and
  for `popstate`; Safari gets the CSS version: its engine crashed on the API); CSS under "Page changes" in `globals.css`.
- Eagle (verse of the day / push in the foreground): `lib/eagle.ts` + `components/eagle/`; one flight per event, setting `eagle_verse`.
- Errors: every message comes from `lib/errors/error-catalog.ts` (`classifyError`) and is shown with `<ActionableErrorCard />` or
  `toast` from `@/lib/toast` (never `sonner` directly), both with "Report issue" → `/api/report-issue`; reports are cleaned in
  `lib/errors/report.ts`. JSON inside an inline script goes through `scriptJson` (`lib/inline-script.ts`).
- Reviews: table `reviews` (one per account, RLS tested on PGlite in `scripts/db/`), `/api/reviews`, `lib/reviews.ts`;
  owner e-mails through `lib/mailer.ts`. The older `feedback` table (out of 10) is read by the admin page only.
- Verse of the Day: `assets/random.xls` → `public/data/daily-verses.json` (each verse in ar + en + coptic, `scripts/bible/sync-daily-verses.mts`). Notifications: `docs/NOTIFICATIONS.md`.
- Shared types: `types/quiz.ts` (Quiz/Group/GameState/PublicQuestion), `types/forms.ts`, `types/global.d.ts`
  (feature-detected browser APIs). `lib/error-message.ts` turns a caught `unknown` into text.
- `supabase/migrations/*.sql` idempotent SQL. **Never assume it was applied** — it's run by hand in the dashboard.
- `data/` big datasets (RAG, synaxarium, `coptish-datastore` submodule-like folder).

## Data model (Supabase)
`bible_verses(id, book_name, chapter_number, verse_number, vocalized_text, plain_text, fts_vector)` — 35,797 rows,
76 books, keys like `01-Genesis`. See `docs/BIBLE_SUPABASE_GUIDE.md`. Other tables used by code: `quizzes`,
`quiz_groups`, `quiz_responses`, `answers`, `game_state`, `trashed_quizzes`, `feedback`, `articles`,
`article_likes`, `bible_favorites`, `profiles`, `church_forms`, `church_form_responses`, `saraha_links`,
`saraha_messages`, `content_views`, `daily_verses_pool`, `fathers_quotes`, `meeting_days`, `lesson_notes`,
`class_rooms`, `hymn_timings`, `site_feedback`, `quiz_score_revisions`, `community_*`, `conversations`, `messages`, `orthodox_documents` (pgvector, RPC `match_orthodox_documents`).

## Critical invariants (do not break)
1. **Secrets**: only `NEXT_PUBLIC_*` may reach the browser. `SUPABASE_SERVICE_ROLE_KEY` is imported only by
   `lib/supabaseAdmin.ts` and used only inside route handlers *after* an ownership/auth check.
2. **Every unauthenticated route that costs money or writes data** (AI, TTS, STT, exports, saraha, forms,
   analytics) must call `guardRateLimit` + `guardBodySize` first. New route ⇒ add both.
3. **Cron routes** use `verifyCronAuth(request)` — it fails closed when `CRON_SECRET` is unset. Never compare
   `Bearer ${process.env.X}` inline (that accepts `Bearer undefined`).
4. **Admin** = confirmed Supabase e-mail equal to `NEXT_PUBLIC_GMAIL` via `isAdminUser`. Don't re-implement.
5. **Redirect targets** from user input go through `safeRedirectPath`; never build redirects from
   `x-forwarded-host`. Pages that need an account send visitors to `/auth/login?next=<path>`.
6. **HTML rendering**: only via `sanitizeHtml()` (allow-list). No raw `dangerouslySetInnerHTML`.
7. **PostgREST filters**: never interpolate user text into `.or()`/`.filter()` strings — validate (`UUID_RE`) or
   `quotePostgrestValue()`. LIKE input goes through `escapeLike()`; Arabic through `normalizeArabicSearch()`.
8. **Quiz answers** live only in `quiz_answer_keys` (owner-read RLS; a DB trigger strips `correctAnswer` from
   `quizzes.questions`) and in the server-side solo bank (`church-quiz-bank`). Grading is server-side
   (`/api/quizzes/[id]/submit-answer`, `/api/exam/individual/verify`); never ship `correctAnswer` to players. The join
   code opens `/host-data` only for a quiz without an owner.
9. **Public feedback** never exposes `email`/`user_id` (see `lib/feedback-privacy.ts` allow-list).
10. The bible table is **public read-only**: no write policy, writes revoked. Don't add one.
11. In-memory rate limiting is per serverless instance (best effort). Swap `checkRateLimit`'s store for
    Redis/Upstash if you need hard limits.
12. **Chat input is untrusted**: messages go through `toCoreMessages` (`lib/chat-messages.ts`) — client roles are
    only `user`/`assistant`, never `system`.
13. **No exception text in responses**: `__tests__/api/error-responses.test.ts` fails if a `route.ts` returns
    `errorMessage(err)` / `err.message`. Log it, return a generic message.
14. `lib/supabaseAdmin.ts` is a lazy proxy: importing it never needs the secret (CI builds without secrets);
    it throws on first use when unset.
15. Generated PWA files (`public/sw.js`, `workbox-*.js`, `worker-*.js`, `swe-worker-*.js`, `fallback-*.js`) are
    git-ignored build output — don't commit them.

## Conventions
- UI strings in Arabic by default; use logical CSS (`ms-`, `ps-`, `text-start`) so RTL/LTR both work.
- Spacing scale was migrated ×4 (see `docs/tailwind-spacing-roadmap.md`); use the project's spacing utilities.
- Route handlers return generic error text; log details server-side only.
- Tests live in `__tests__/` (Jest, node env, `@/` alias; add `@jest-environment jsdom` per file for React/DOM).
  Add a regression test with every security fix.
- Lint is zero-warning: use real types (`unknown` + narrowing, shared types) instead of `any`; React 19.2
  patterns for hooks (`useEffectEvent` for non-reactive logic in effects, `useSyncExternalStore`, adjusting state
  during render) instead of `eslint-disable`; `next/image` instead of `<img>`.
- Commits: small, atomic, conventional (`fix(security): …`, `perf: …`, `docs: …`).

## Known gotchas
- `jest` + Windows worktrees: globs break on backslash paths ⇒ config uses `testRegex`.
- TypeScript 6 doesn't auto-include `@types/*`; `tsconfig.json` lists `types: ["node","jest"]`.
- ESLint must stay on v9 until `eslint-config-next` supports 10.
- `/_vercel/*` script URLs 404 outside Vercel — expected locally.
- Home commit widget reads `/api/github/latest-commit` (server-cached 10 min; optional server-only `GITHUB_TOKEN`). Never call api.github.com from the browser: its anonymous limit is 60/h per IP.
- Vercel Analytics / Speed Insights render only when `process.env.VERCEL` is set (their scripts 404 elsewhere).
- `/exam/quiz/test` is a dev harness: `notFound()` in production.
- Bundled `bible_fixed.json` has 67 books (66 canonical in Protestant order + 2 Maccabees at index 65, Revelation at 66 — indices are stored by favorites, never reorder); `arabic_deuterocanon.json` adds the other 9, so the reader and Supabase both have 76.
- Build with `NEXT_PUBLIC_SUPABASE_URL` and `…_ANON_KEY` set, or sign-in and the browser suites that need it fail (the values are inlined).
- While React streams a page, its hidden copy (`[hidden][id^="S:"]`) is in the document for a moment: browser tests wait until it is gone.
- Browser suites from one address share the app's own limits and the mocked tables: run `e2e-community` and `e2e-moderation` one at a
  time, with a fresh server for each. A 429 there is the app working.
- A new home section must fit the ring (`.home-wheel` in `globals.css`); a test measures it.
- Toasts on phones come from the top and let taps through (`components/ui/sonner.tsx`, `globals.css`): at the bottom they covered the next button.
- Files read by a route: give `path.join(process.cwd(), …)` the whole literal folder. A variable right after `"public"` or `"data"` packs all of it into the
  function, and Vercel refuses one above 250 MB only when it deploys. `postbuild` (`scripts/check-function-size.mjs`) stops at 150 MB.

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
npm run build          # next build --webpack (+ next-sitemap postbuild)
npm start              # serve production build
npm run type-check     # tsc --noEmit            (must be 0 errors)
npm run lint           # eslint                  (0 errors; warnings are tracked debt)
npm test               # jest                    (__tests__/**.test.ts)
BASE_URL=http://localhost:3100 node scripts/e2e-smoke.mjs   # headless Chrome sweep of all routes
```
Install with `npm install --legacy-peer-deps`.

## Layout
- `app/[locale]/**` pages. Locales `ar` (default, **no URL prefix**), `en`, `cop` (`localePrefix: "as-needed"`;
  `/ar/x` 307-redirects to `/x`). `i18n/routing.ts` is the source of truth; strings in `messages/*.json`.
- `app/api/**` route handlers. `proxy.ts` = i18n routing + Supabase session refresh (API routes are excluded).
- `lib/` domain + infra: `api-guard.ts` (rate limit, body cap, cron auth, safe redirect), `api-helpers.ts`
  (`isAdminUser`, `withErrorHandling`), `rate-limit.ts`, `arabic-search.ts`, `sanitize-html.ts`,
  `feedback-privacy.ts`, `supabase.ts` (browser/anon singleton), `supabase/server.ts` (cookie client),
  `supabaseAdmin.ts` (service role, **server only**), `bible-utils.ts`, coptic calendar/readings engines.
- `public/bible-json/*.json` offline Bible (loaded client-side by `lib/bible-utils.ts`, falls back to Supabase).
- `supabase/migrations/*.sql` idempotent SQL. **Never assume it was applied** — it's run by hand in the dashboard.
- `data/` big datasets (RAG, synaxarium, `coptish-datastore` submodule-like folder).

## Data model (Supabase)
`bible_verses(id, book_name, chapter_number, verse_number, vocalized_text, plain_text, fts_vector)` — 35,797 rows,
76 books, keys like `01-Genesis`. See `docs/BIBLE_SUPABASE_GUIDE.md`. Other tables used by code: `quizzes`,
`quiz_groups`, `quiz_responses`, `answers`, `game_state`, `trashed_quizzes`, `feedback`, `articles`,
`article_likes`, `bible_favorites`, `profiles`, `church_forms`, `church_form_responses`, `saraha_links`,
`saraha_messages`, `content_views`, `daily_verses_pool`, `fathers_quotes`, `meeting_days`, `lesson_notes`,
`conversations`, `messages`, `orthodox_documents` (pgvector, RPC `match_orthodox_documents`).

## Critical invariants (do not break)
1. **Secrets**: only `NEXT_PUBLIC_*` may reach the browser. `SUPABASE_SERVICE_ROLE_KEY` is imported only by
   `lib/supabaseAdmin.ts` and used only inside route handlers *after* an ownership/auth check.
2. **Every unauthenticated route that costs money or writes data** (AI, TTS, STT, exports, saraha, forms,
   analytics) must call `guardRateLimit` + `guardBodySize` first. New route ⇒ add both.
3. **Cron routes** use `verifyCronAuth(request)` — it fails closed when `CRON_SECRET` is unset. Never compare
   `Bearer ${process.env.X}` inline (that accepts `Bearer undefined`).
4. **Admin** = confirmed Supabase e-mail equal to `NEXT_PUBLIC_GMAIL` via `isAdminUser`. Don't re-implement.
5. **Redirect targets** from user input go through `safeRedirectPath`; never build redirects from
   `x-forwarded-host`.
6. **HTML rendering**: only via `sanitizeHtml()` (allow-list). No raw `dangerouslySetInnerHTML`.
7. **PostgREST filters**: never interpolate user text into `.or()`/`.filter()` strings — validate (`UUID_RE`) or
   `quotePostgrestValue()`. LIKE input goes through `escapeLike()`; Arabic through `normalizeArabicSearch()`.
8. **Quiz answers** are checked server-side (`/api/quizzes/[id]/submit-answer`, `/api/exam/individual/verify`);
   never ship `correctAnswer` to players.
9. **Public feedback** never exposes `email`/`user_id` (see `lib/feedback-privacy.ts` allow-list).
10. The bible table is **public read-only**: no write policy, writes revoked. Don't add one.
11. In-memory rate limiting is per serverless instance (best effort). Swap `checkRateLimit`'s store for
    Redis/Upstash if you need hard limits.
12. Generated PWA files (`public/sw.js`, `workbox-*.js`, `worker-*.js`, `swe-worker-*.js`, `fallback-*.js`) are
    git-ignored build output — don't commit them.

## Conventions
- UI strings in Arabic by default; use logical CSS (`ms-`, `ps-`, `text-start`) so RTL/LTR both work.
- Spacing scale was migrated ×4 (see `docs/tailwind-spacing-roadmap.md`); use the project's spacing utilities.
- Route handlers return generic error text; log details server-side only.
- Tests live in `__tests__/` (Jest, node env, `@/` alias). Add a regression test with every security fix.
- Commits: small, atomic, conventional (`fix(security): …`, `perf: …`, `docs: …`).

## Known gotchas
- `jest` + Windows worktrees: globs break on backslash paths ⇒ config uses `testRegex`.
- TypeScript 6 doesn't auto-include `@types/*`; `tsconfig.json` lists `types: ["node","jest"]`.
- ESLint must stay on v9 until `eslint-config-next` supports 10.
- `/_vercel/*` script URLs 404 outside Vercel — expected locally.
- Home page polls the GitHub API from the browser (commit widget); it never reaches "network idle".
- Bundled `bible_fixed.json` has 66 books; Supabase has 76 (deuterocanon included).

# Audit Report — Abouna Faltaous

Branch `audit/hardening-and-polish` · scope: whole repository (Next 16 app, 38 API routes, Supabase usage, PWA, content).

**Status legend** — ✅ *Fixed & Verified* · 🟡 *Partially Fixed* · 🛠️ *Manual Supabase/Deployment Action Required* · 📌 *Open (tracked debt)*

> **Not verifiable from the repo:** the live Supabase project (actual RLS policies, grants, column list) and
> Vercel settings. Everything that depends on them is marked 🛠️ and backed by SQL in `supabase/`.
> Run `supabase/diagnostics/rls_audit.sql` first — it tells you which items below really apply.

---

## 0. Executive numbers

| Metric | Before | After |
|---|---|---|
| `tsc --noEmit` errors | 0 | 0 |
| ESLint | **could not run** (config crash) | 0 errors / 641 warnings (debt, see §6) |
| Jest tests | 0 (script existed, no tests/config) | 77 passing |
| `npm audit --omit=dev` | 32 vulns (**3 critical**, 14 high) | see §Evidence (0 critical) |
| Unauthenticated costly endpoints without rate limit | 16 | 0 |
| Production build | ✅ | ✅ |
| Dependencies removed (unused) | – | 21 packages (+186 transitive) |

---

## 1. Critical

| ID | Finding | Status |
|---|---|---|
| C-1 | **Cron endpoints accept `Bearer undefined`** when `CRON_SECRET` is unset (`authHeader !== \`Bearer ${process.env.CRON_SECRET}\``) — anyone can trigger mass push notifications to *all* subscribers (`send-mass-notification`, `send-confession-notification`, `daily-verse`, `daily-quote`, `cron/daily-summary`). Non-constant-time compare. | ✅ `verifyCronAuth` fails closed, ≥16-char secret, `timingSafeEqual`. Tests. 🛠️ **Set `CRON_SECRET` in Vercel + GitHub Actions secrets.** |
| C-2 | **Open redirect + host-header injection** in `/api/callback`: `next` was appended to `https://${x-forwarded-host}` ⇒ `next=@evil.com` or a forged `X-Forwarded-Host` redirected the user (post-login phishing). Provider error text reflected into the URL. | ✅ Same-origin `new URL(next, origin)` + `safeRedirectPath`; no reflection. Tests. |
| C-3 | **Quiz data is world-writable/readable through the anon key by design.** `lib/supabase-utils.ts` runs `update/delete/insert` on `quizzes`, `quiz_groups`, `game_state`, `quiz_responses`, `trashed_quizzes` directly from the browser with the anon key, and `getQuiz` does `select *` (includes `correctAnswer`). Unless RLS is configured, any visitor can read all answers, delete or overwrite anyone's quiz, or set scores. | 🛠️ Cannot be fixed in code alone (needs a server-mediated quiz API or ownership-based RLS). Run `rls_audit.sql`; at minimum make `quizzes.questions` unreadable to anon and add owner policies. See §8 recommendation. |
| C-4 | **16 unauthenticated paid/expensive endpoints with no abuse protection** (`/api/chat`, `generate`, `generate-icon`, `tts`, `speech-to-text`, `notes/*`, `slides/*`, `preparation/generate`, `quizzes/generate`, `orthodox-rag/search`): unlimited Gemini/Replicate/Groq/ElevenLabs spend, unbounded request bodies. | ✅ Per-IP limits + `Content-Length` caps (`guardRateLimit`/`guardBodySize`). 🟡 Limiter is per serverless instance — use Upstash/Vercel KV for hard guarantees. |

## 2. High

| ID | Finding | Status |
|---|---|---|
| H-1 | **PII leak:** `GET /api/feedback` returned `select *` for public reviews — **e-mail address and user id of every reviewer** to anonymous visitors. | ✅ allow-list projection (`lib/feedback-privacy.ts`), tests. |
| H-2 | **Saraha (anonymous inbox) spoofing:** `send_message` trusted client-supplied `servantId`; anyone could inject messages into any servant's inbox, unlimited size, unauthenticated, no rate limit. Public slug lookup also returned the servant's `user_id`. | ✅ recipient derived from the active link server-side, UUID validation, 2 000-char cap, sanitised, rate limited, `user_id` no longer returned. |
| H-3 | **Forms:** `submit_response` accepted any `formId` (even closed / non-existent), any JSON size; `admin_collaborators.cs.{email}` PostgREST filter built from a string. | ✅ UUID check, form must exist & be active, 100 KB cap, `quotePostgrestValue`, e-mail regex. |
| H-4 | **`analytics/track` used the service-role key** (falling back to anon) for an unauthenticated endpoint, trusted `userId` from the body and accepted unbounded strings ⇒ forged analytics + write abuse with RLS bypass. | ✅ anon key only, zod-validated, `user_id: null`, rate limited, 2 KB cap. |
| H-5 | **Admin = `email === NEXT_PUBLIC_GMAIL`** with non-null assertion (crash if unset) and no `email_confirmed_at` check; hard-coded personal e-mail fallback in `lib/onesignal.ts`. | ✅ `isAdminUser` (confirmed e-mail, fails closed); fallback removed. 🛠️ Keep **Confirm email ON** in Supabase Auth. |
| H-6 | **XSS sinks:** `dangerouslySetInnerHTML` on readings/synaxarium text and chat answers without a common sanitiser (ChatBot used DOMPurify with defaults, others none). | ✅ `sanitizeHtml` allow-list; fails closed (strips tags) when no DOM. |
| H-7 | **Quiz scoring abuse:** `submit-answer` let a team resubmit the correct answer repeatedly to farm points; `verify-admin-code` allowed unlimited guessing; quiz codes used `Math.random()`. | ✅ replay rejected (409), 10/min throttle, `crypto.getRandomValues`. 🟡 `teamId ↔ quizId` membership and time-window checks still rely on client honesty (see §8). |
| H-8 | **Dependency vulnerabilities:** 32 prod vulns incl. critical `next`, `vm2`, `proxy-addr`; 14 high (`ws`, `engine.io`, `body-parser`, `dompurify`, `zod`…). 21 packages were unused (express, socket.io, googleapis, openai, …) incl. a typosquat-looking `data-fns`. | ✅ unused removed, `npm audit fix`, zod 4. Remaining: see Evidence (`next-pwa → workbox-build → glob`, moderate, build-time only). |
| H-9 | **ESLint never worked** (`brace-expansion` override broke minimatch; plugin/ESLint 10 mismatch) ⇒ zero static analysis. Dev tooling `npm run lint` used removed `next lint`. | ✅ flat config, ESLint 9, 0 errors. |
| H-10 | **Bible sync/search drift from the real schema:** `/api/bible-sync` selected non-existent columns (`book_display_name`, `text_plain`, `text_vocalized`) ⇒ always 500, and would have been truncated at 1 000 rows; `/api/bible/search` fallback selected `vocalized_text` only, unbounded `limit/offset`, `NaN` on junk, `ilike` wildcard injection (`%`), no normalisation (tashkeel) and the RPC `search_bible_verses` was not defined anywhere in the repo. | ✅ rewritten against the verified schema, paginated, clamped, escaped; RPC + indexes in migration. 🛠️ Apply the migration. |
| H-11 | **Bible table protection unverifiable / missing.** No SQL in repo; Supabase grants `anon` full DML on new tables by default. | 🛠️ `20261206…_bible_verses_read_only_and_search.sql`: RLS on, SELECT-only policy, `REVOKE` writes. |

## 3. Medium

| ID | Finding | Status |
|---|---|---|
| M-1 | `GET /api/add-fav-from-notification`: `parseInt` NaN written to DB, `getSession()` (unverified cookie) used for auth, redirect to non-existent `/login`, state change on GET. | ✅ strict integer parsing, `getUser()`, `/auth/login`; idempotent upsert kept (needed for push deep-links) and rate limited. |
| M-2 | Error text leakage: many routes returned `error.message` (SQL/PostgREST internals) to clients. | ✅ generic messages in `withErrorHandling`, feedback, forms, saraha, cron; details logged server-side. |
| M-3 | `cron/daily-summary` used the cookie-bound anon client — with RLS it always counts **0** rows (feature silently dead). | ✅ service-role client in the cron only. |
| M-4 | `rate-limit.ts`: module-level `setInterval` (timer leak in serverless/tests), unbounded Map growth, `x-forwarded-for` spoofable junk keys, fallback IP `127.0.0.1` shared by everyone. | ✅ lazy sweep, 5 000-key cap, IP-shape validation, `"unknown"` bucket. |
| M-5 | **CSP was effectively empty** (`script-src … https:` + `'unsafe-eval'`), `X-XSS-Protection: 1; mode=block` (itself an attack vector). | 🟡 `unsafe-eval` only in dev, explicit script host allow-list, `object-src 'none'`, `base-uri`, `form-action`, COOP, `X-XSS-Protection: 0`. `'unsafe-inline'` remains (Next inline bootstrap + OneSignal); move to nonces next. |
| M-6 | Service worker `CacheFirst` for **every `.json` for 1 year** ⇒ corrected Bible/quote data never reaches returning users. | ✅ `StaleWhileRevalidate`, 30-day expiry. |
| M-7 | SEO: `metadataBase` from `VERCEL_URL` (per-deployment preview host), OG image was `favicon.ico` 1200×630, no Twitter card, JSON-LD hard-coded host. | ✅ `NEXT_PUBLIC_SITE_URL` canonical, logo OG image, Twitter card, JSON-LD uses base URL. |
| M-8 | `middleware.ts` deprecated in Next 16; middleware crashed the whole site if Supabase env was missing/unreachable (`!` assertions, un-caught `getUser`). | ✅ `proxy.ts`, graceful degradation. |
| M-9 | Admin `articles` POST had no length limits; `category` unsanitised. | ✅ bounds. |
| M-10 | Generated PWA bundles (`sw.js`, `workbox-*.js`, …) were committed ⇒ noisy diffs and stale caches; 118-file `.spacing-backup/`, scratch `*.md` and `skills-lock.json` tracked. | ✅ untracked + git-ignored / removed. |
| M-11 | `.env.example` was a notes file, not a template; `.env*` rule would have ignored a real one. | ✅ template with zero secrets + `!.env.example`. |
| M-12 | `NEXT_PUBLIC_RECAPTCHA_SECRET_KEY` exists in the local `.env.local` — a secret behind a client-exposed prefix. Not referenced by code. | 🛠️ If it is a real reCAPTCHA *secret*, **rotate it** and delete the variable; never use `NEXT_PUBLIC_` for secrets. |
| M-13 | Duplicate rows in `bible_verses` (Matthew 12:3/12:4 ids 28184/28230, 28185/28231); empty verse Wisdom 13:19 (id 18708). | 🛠️ Detected; clean-up SQL provided (commented, review first). UI reading from bundled JSON unaffected. |
| M-14 | `feedback` table apparently has no `name` column (`column feedback.name does not exist` in the running app) ⇒ reviews with a name fail to insert / list 500. | ✅ API degrades gracefully; 🛠️ `alter table public.feedback add column if not exists name text;` (in `rls_audit.sql`). |
| M-15 | `lib/supabaseAdmin.ts` accepts three spellings of the key including the typo `SUPABASE_SERVIC_ROLE_SECRET` and silently falls back to `""`. | 📌 Standardise on `SUPABASE_SERVICE_ROLE_KEY`; documented in `.env.example`. |

## 4. Low / informational

| ID | Finding | Status |
|---|---|---|
| L-1 | `poweredByHeader` exposed `X-Powered-By: Next.js`. | ✅ off |
| L-2 | `/api/*` responses indexable; | ✅ `X-Robots-Tag: noindex` |
| L-3 | `console.log` of full quiz rows (incl. correct answers) on update. | ✅ removed |
| L-4 | `/_next/image … &amp;w=3840` 400 on some `priority` images (preload `imageSrcSet` double-escaped by the framework; the real image still loads). | 📌 framework quirk, harmless |
| L-5 | Many pages have no `<h1>` (admin, al7an, auth/login, bible, chat, exam-settings, liturgies, saraha, forms…). | 📌 a11y/SEO — add one visually-hidden `<h1>` per route |
| L-6 | Home page polls GitHub's commit API from every visitor's browser (60 req/h/IP unauthenticated limit, never "network idle"). | 📌 move to a cached server fetch (ISR) |
| L-7 | `Bible` page downloads a 9.4 MB JSON up-front (brotli ≈ 2–3 MB). Offline-first by design. | 📌 split per book (`/bible-json/<book>.json`) + lazy-load; Supabase paging fallback already exists |
| L-8 | `public/` holds **228 MB** of media (mp3/mp4/png) in git ⇒ 1.5 GB `.git`. | 📌 move to R2/Supabase Storage/Git LFS |
| L-9 | `lib/supabase.ts` imports `dotenv` in a module that is also bundled for the browser (needs the `fs:false` webpack fallbacks). | 📌 remove dotenv import (Next loads `.env*` itself) |
| L-10 | `/api/chat` RAG uses `@xenova/transformers` dynamic import (heavy, high-severity transitive `sharp`/`onnx`). | 📌 prefer Gemini embeddings only |
| L-11 | `exam-groups` logs `Error loading questions: No questions found for selected categories` when nothing is selected (unhandled UX state). | 📌 show an empty state |
| L-12 | `/bible/day/NOPE` triggers a 406 (`.single()` with 0 rows). | 📌 use `.maybeSingle()` + friendly empty state |

## 5. Edge-case review (what was checked)

| Area | Result |
|---|---|
| Invalid / huge / negative `limit`, `offset`, NaN | ✅ clamped (tests) |
| Empty, 1-char, whitespace/diacritics-only search | ✅ returns `[]` without DB hit (tests) |
| Arabic: tashkeel, hamza forms, ى/ي, ة/ه, Arabic-Indic digits, tatweel, RTL/LTR mixing | ✅ `normalizeArabicSearch` + SQL twin (tests) |
| `%`, `_`, `\` in search; quotes/commas/parens in PostgREST filters | ✅ escaped (tests) |
| Malformed JSON, missing fields, wrong types | ✅ validated on touched routes (tests) |
| Rapid double submit | ✅ quiz replay 409; rate limits on writes; 🟡 feedback form has no client debounce |
| Offline / flaky network | 🟡 SW strategies reviewed & fixed for JSON; API caches for read-only endpoints OK; quizzes need network by design |
| Missing env vars | ✅ proxy/cron/analytics/search degrade (no crash) |
| Missing assets / 404 | ✅ 404 page renders with status 404; broken-image sweep in E2E |
| Back/forward | 🟡 not exhaustively scripted (covered only by route sweep) |
| Extreme viewports (390 px mobile, 1280 desktop) | ✅ no horizontal overflow on any route |
| Pagination boundaries | ✅ RPC limit ≤ 100, `range` paging for full download |

## 6. Code-quality backlog (📌 tracked, intentionally not mass-edited)

Lint warnings kept as warnings so CI is green and new code can't regress without notice:
`@typescript-eslint/no-explicit-any` ≈ 304, `no-unused-vars` ≈ 281, `react-hooks/exhaustive-deps` 21,
`react-hooks/set-state-in-effect` 14, `react-hooks/immutability` 3 (functions used before declaration inside
effects — latent TDZ risks in `exam-individual`, `ServantOnboardingTour`, `QuizHostGame`), `no-img-element` 11,
`alt-text` 3. Duplicate logic: Bible book-name maps exist in `bible-utils.ts`, `readings/route.ts`,
`daily-verse/route.ts`, `Widgets.tsx` (4 copies of `DB_TO_ARABIC`).

## 7. Performance notes

* Static JS output (`.next/static`) is **48 MB before and after** — this pass removed server-side dead weight
  (186 packages) but did not change client bundles. Real wins left: lazy-load `pptxgenjs/docx/xlsx/html2canvas`
  (client imports found in exam/quiz pages), split the Bible JSON, remove `framer-motion` from the critical path.
* Added: `Cache-Control` for `/bible-json`, CDN caching for search (`s-maxage=3600`) and bible-sync
  (`s-maxage=86400`), search index (`gin_trgm`) + `(book, chapter, verse)` btree + `fts_vector` GIN.
* `proxy.ts` calls `supabase.auth.getUser()` on every page navigation (network round-trip to Supabase Auth).
  Acceptable for correctness; consider skipping for routes with no auth (`/bible`, `/al7an`) via the matcher.

## 8. Recommended next steps (not done — need product decisions)

1. **Quiz architecture:** move host/player writes behind route handlers (service role + ownership checks) or add
   owner-based RLS (`created_by = auth.uid()`; guests need a signed host token). Strip `correctAnswer` from
   anon-readable columns (separate `quiz_answers` table with no anon grant).
2. Shared rate-limit store (Upstash/KV) and Cloudflare/Vercel WAF rules for `/api/chat`, `/api/tts`.
3. CSP nonces (drop `'unsafe-inline'`), `Reporting-API`.
4. Per-route `generateMetadata` (most pages are client components, so titles/descriptions are generic) +
   `h1` per route + sitemap with `hreflang`.
5. Move media out of git.

## 9. Evidence

See **§ Final verification** appended below (generated at the end of the run).

---

## Final verification

| Gate | Result |
|---|---|
| `npx tsc --noEmit` | 0 errors |
| `npx eslint …` | 0 errors, 640 warnings (backlog §6) |
| `npx jest` | 6 suites, **77 tests passing** |
| `npm audit --omit=dev` | **0 critical, 0 high**, 4 moderate (was 32 incl. 3 critical / 14 high) — remaining are `next-pwa → workbox-build → glob` build-time chain |
| `next build --webpack` | exit 0 (before and after); `.next/static` 48 MB before / 48 MB after |
| Service-worker precache | 316 entries / ~243 MB → 282 entries, **0 media files** (fixes `QuotaExceededError` on first visit) |
| E2E (`scripts/e2e-smoke.mjs`, headless Chrome, 52 routes × desktop 1280 + mobile 390, fresh `ar-EG` context per route) | **104/104 page-loads clean** after the final fixes: 0 uncaught exceptions, 0 console errors, 0 hydration warnings, 0 failed same-origin assets, 0 horizontal overflow, RTL on every Arabic route, 404 page returns 404 |
| curl security checks (production server) | all 5 cron routes → 401 for no header **and** `Bearer undefined`; `/api/callback?next=//evil.com` + forged `X-Forwarded-Host` → same-origin redirect; oversize body → 413; 6th rapid `/api/generate` → 429; forged Saraha → rejected; CSP/HSTS/XFO/nosniff/COOP/Referrer/Permissions-Policy present, no `X-Powered-By` |
| Bible data | `/api/bible-sync` returns 76 books / 35,797 verses; Arabic search normalises tashkeel |

### Found while running E2E (fixed)

* **SW precached ~243 MB** (mp3/mp4/Bible JSON) → `QuotaExceededError` uncaught page errors → `publicExcludes` + 5 MB precache cap. ✅
* **`GET /api/feedback` 500** on the live schema (no `feedback.name`) → schema-agnostic allow-list projection; insert falls back without `name`. ✅ 🛠️ add the column.
* **`upgrade-insecure-requests`** made localhost/http dev & `next start` assets fail (`ERR_SSL_PROTOCOL_ERROR`) → removed (HSTS already enforces HTTPS in production). ✅
* **`alternates.canonical: "/"` on every page** told search engines every page was the home page → removed (per-route canonicals are the correct follow-up). ✅
* `exam-groups` logged an expected empty state with `console.error` → `console.warn`. ✅

### Manual actions required (🛠️) — in this order

1. **Supabase SQL Editor:** run `supabase/diagnostics/rls_audit.sql` (read-only) and review §1–§3. Then run
   `supabase/migrations/20261206000000_bible_verses_read_only_and_search.sql` (idempotent). Optionally
   `alter table public.feedback add column if not exists name text;`.
2. **Quiz tables RLS** (`quizzes`, `quiz_groups`, `game_state`, `quiz_responses`, `answers`, `trashed_quizzes`): fix whatever the audit flags (finding C-3).
3. **Vercel env:** set `CRON_SECRET` (≥16 random chars; same value as the GitHub Actions secret), `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GMAIL`.
4. **Keys:** rotate and rename `NEXT_PUBLIC_RECAPTCHA_SECRET_KEY` (secret under a public prefix). Rotate any key that was ever committed or pasted in tickets/chat. Keep Supabase **Confirm email = ON**.
5. Optional clean-up of the duplicate Matthew 12:3/4 rows and empty Wisdom 13:19 (commented block in the migration).

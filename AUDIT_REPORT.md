# Audit Report — Abouna Faltaous

Branch `audit/hardening-and-polish` · scope: whole repository (Next 16 app, 38 API routes, Supabase usage, PWA, content).

**Status legend** — ✅ *Fixed & Verified* · 🟡 *Partially Fixed* · 🛠️ *Manual Supabase/Deployment Action Required* · 📌 *Open (tracked debt)*

> **Not verifiable from the repo:** the live Supabase project (actual RLS policies, grants, column list) and
> Vercel settings. Everything that depends on them is marked 🛠️ and backed by SQL in `supabase/`.
> Run `supabase/diagnostics/rls_audit.sql` first — it tells you which items below really apply.

---

## 0. Executive numbers

| Metric | Before (main) | After (PR #463) |
|---|---|---|
| `tsc --noEmit` errors | 0 | 0 |
| ESLint (`eslint . --max-warnings 0`, whole repo) | **could not run** (config crash) | **0 errors / 0 warnings** (was 681 once it ran) |
| Jest | 0 tests | **15 suites / 167 tests** |
| `npm audit` (all deps) | 32+ vulns (**3 critical**, 14 high) | **0** |
| Open Dependabot alerts | ~100 | 0 after merge (all remaining ones are in `functions/` — deleted here — or old `glob`/`minimatch` — upgraded here) |
| Unauthenticated costly endpoints without rate limit | 16 | 0 |
| API routes returning exception text to clients | 21+ | 0 (guarded by a test over every `route.ts`) |
| Strict E2E (console errors/warnings, page errors, failed requests, CSP, a11y basics) | live site: 0/53 routes clean | **106/106** page loads clean (53 routes × desktop + mobile) |
| `/liturgies` client JS | 41.7 MB | 29 KB |
| `/bible` first load | 9.4 MB JSON | skeleton + one book chunk |
| Tracked media in `public/` | 10.6 MB images + unused files | 3.6 MB (optimised), unused removed; history cleanup script ready |
| Production build | ✅ | ✅ (0 warnings) |

---

## 1. Critical

| ID | Finding | Status |
|---|---|---|
| C-1 | **Cron endpoints accept `Bearer undefined`** when `CRON_SECRET` is unset (`authHeader !== \`Bearer ${process.env.CRON_SECRET}\``) — anyone can trigger mass push notifications to *all* subscribers (`send-mass-notification`, `send-confession-notification`, `daily-verse`, `daily-quote`, `cron/daily-summary`). Non-constant-time compare. | ✅ `verifyCronAuth` fails closed, ≥16-char secret, `timingSafeEqual`. Tests. 🛠️ **Set `CRON_SECRET` in Vercel + GitHub Actions secrets.** |
| C-2 | **Open redirect + host-header injection** in `/api/callback`: `next` was appended to `https://${x-forwarded-host}` ⇒ `next=@evil.com` or a forged `X-Forwarded-Host` redirected the user (post-login phishing). Provider error text reflected into the URL. | ✅ Same-origin `new URL(next, origin)` + `safeRedirectPath`; no reflection. Tests. |
| C-3 | **Quiz data is world-writable/readable through the anon key by design.** `lib/supabase-utils.ts` runs `update/delete/insert` on `quizzes`, `quiz_groups`, `game_state`, `quiz_responses`, `trashed_quizzes` directly from the browser with the anon key, and `getQuiz` does `select *` (includes `correctAnswer`). Unless RLS is configured, any visitor can read all answers, delete or overwrite anyone's quiz, or set scores. | ✅ Answers never reach players: `quiz_answer_keys` table (owner-read RLS) + trigger that strips `correctAnswer` from `quizzes.questions`; grading only server-side (`submit-answer`, `exam/individual/verify`); the solo-exam bank lives server-side (`church-quiz-bank`). RLS on all quiz tables verified by the owner (req.md). 🛠️ **Apply `20261207000000_quiz_answer_keys.sql` after merging** (req.md §2). |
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
| M-15 | `lib/supabaseAdmin.ts` accepts three spellings of the key including the typo `SUPABASE_SERVIC_ROLE_SECRET` and silently falls back to `""`; it was created at import time, so any build without the secret (CI, previews) crashed. | ✅ Lazy client: importable without secrets, throws a clear error on first use (tests). Canonical name `SUPABASE_SERVICE_ROLE_KEY`. |

## 4. Low / informational

| ID | Finding | Status |
|---|---|---|
| L-1 | `poweredByHeader` exposed `X-Powered-By: Next.js`. | ✅ off |
| L-2 | `/api/*` responses indexable; | ✅ `X-Robots-Tag: noindex` |
| L-3 | `console.log` of full quiz rows (incl. correct answers) on update. | ✅ removed |
| L-4 | `/_next/image … &amp;w=3840` 400s. | ✅ cause was next-pwa's `aggressiveFrontEndNavCaching` scraping escaped URLs; disabled. |
| L-5 | Many pages have no `<h1>` and all pages shared one `<title>`. | ✅ `lib/route-metadata.ts` + generated per-route layouts (`npm run routes:layouts`): unique title/description/canonical/OG per route and locale, `noindex` on private routes, sr-only `<h1>` where the page has none. E2E fails on a missing h1 or a duplicate title. |
| L-6 | Home page polls GitHub's commit API from every visitor's browser (60 req/h/IP unauthenticated limit, never "network idle"). | 📌 move to a cached server fetch (ISR) |
| L-7 | `Bible` page downloads a 9.4 MB JSON up-front (brotli ≈ 2–3 MB). | ✅ per-book chunks generated at prebuild (`scripts/build-bible-chunks.mjs`), skeleton + current book only, full Bible only when search opens; SW `CacheFirst` keeps it offline. |
| L-8 | `public/` holds **228 MB** of media in git ⇒ 1.5 GB `.git`. | ✅ unused media removed, images optimised (10.6 → 3.6 MB). 🛠️ `scripts/clean-git-history.sh` (dry-run default, verified backup bundle, refuses while PRs are open) strips 771 historical blobs (1.43 GiB; pack 908 → 284 MiB in a test run) — run after merge (req.md §6). |
| L-9 | `lib/supabase.ts` imports `dotenv` in a module that is also bundled for the browser (needs the `fs:false` webpack fallbacks). | ✅ dotenv import removed |
| L-10 | `/api/chat` RAG uses `@xenova/transformers` dynamic import (heavy, high-severity transitive `sharp`/`onnx`). | 📌 prefer Gemini embeddings only |
| L-11 | `exam-groups` logs `Error loading questions: No questions found for selected categories` when nothing is selected (unhandled UX state). | ✅ now a warning (empty pool already handled) |
| L-12 | `/bible/day/NOPE` triggers a 406 (`.single()` with 0 rows). | ✅ `.maybeSingle()` |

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

## 6. Code quality

✅ **Lint debt cleared: 681 → 0 warnings, no rule disabled, no `eslint-disable`.** `npm run lint` is now
`eslint . --max-warnings 0` over the whole repo (app, lib, scripts, worker, tests) and CI fails on any warning.
How: real types instead of `any` (`types/quiz.ts`, `types/forms.ts`, `types/global.d.ts`, datastore/RAG types),
dead code deleted (unused state/handlers, 8 unused modules), React 19.2 patterns for hooks (`useEffectEvent`,
`useSyncExternalStore` via `lib/use-stored-state.ts`, state adjusted during render), `next/image`, `next/font`.
The type work surfaced real bugs — see §10.

📌 Still duplicated: Bible book-name maps in `bible-utils.ts`, `readings/route.ts`, `daily-verse/route.ts`, `Widgets.tsx`.

## 7. Performance notes

* Static JS output (`.next/static`) is **48 MB before and after** — this pass removed server-side dead weight
  (186 packages) but did not change client bundles. Real wins left: lazy-load `pptxgenjs/docx/xlsx/html2canvas`
  (client imports found in exam/quiz pages), split the Bible JSON, remove `framer-motion` from the critical path.
* Added: `Cache-Control` for `/bible-json`, CDN caching for search (`s-maxage=3600`) and bible-sync
  (`s-maxage=86400`), search index (`gin_trgm`) + `(book, chapter, verse)` btree + `fts_vector` GIN.
* `proxy.ts` calls `supabase.auth.getUser()` on every page navigation (network round-trip to Supabase Auth).
  Acceptable for correctness; consider skipping for routes with no auth (`/bible`, `/al7an`) via the matcher.

## 8. Recommended next steps (not done — need product decisions)

1. **Quiz architecture:** answers are now server-only (C-3). Remaining: host/player *writes* still go through the
   anon key + RLS; moving them behind route handlers would allow guest hosts without RLS exceptions.
2. Shared rate-limit store (Upstash/KV) and Cloudflare/Vercel WAF rules for `/api/chat`, `/api/tts`.
3. CSP nonces (drop `'unsafe-inline'`), `Reporting-API`.
4. Sitemap with `hreflang` alternates (per-route metadata is done, L-5).
5. Large audio still lives in `public/` (served by Vercel); move to object storage if bandwidth costs matter.

## 9. Evidence

See **§ Final verification** appended below (generated at the end of the run).

---

## Final verification

| Gate | Result |
|---|---|
| `npx tsc --noEmit` | 0 errors |
| `npm run lint` (`eslint . --max-warnings 0`) | **0 errors, 0 warnings** |
| `npx jest` | **15 suites, 167 tests passing** |
| `npm audit` (incl. dev) | **0 vulnerabilities** |
| `next build --webpack` | exit 0, 0 warnings in the build log |
| GitHub Actions CI (Node 24 / npm 11: type-check, lint, tests, audit, build) | green |
| Service-worker precache | 316 entries / ~243 MB → 282 entries, **0 media files** (fixes `QuotaExceededError` on first visit) |
| E2E strict (`scripts/e2e-smoke.mjs`, headless Chrome, 53 routes × desktop 1280 + mobile 390, safe-click sweep + flows) | **106/106 page loads clean**: 0 console errors **or warnings**, 0 page errors / unhandled rejections, 0 hydration warnings, 0 failed requests (incl. `/api`), 0 CSP violations, 0 missing media, every page has an `<h1>`, no duplicate titles, no horizontal overflow. Flows: Bible chapter + Arabic search, solo exam graded server-side, liturgy switch via `/api/liturgies`. |
| curl security checks (production server) | all 5 cron routes → 401 for no header **and** `Bearer undefined`; `/api/callback?next=//evil.com` + forged `X-Forwarded-Host` → same-origin redirect; oversize body → 413; 6th rapid `/api/generate` → 429; forged Saraha → rejected; CSP/HSTS/XFO/nosniff/COOP/Referrer/Permissions-Policy present, no `X-Powered-By` |
| Bible data | `/api/bible-sync` returns 76 books / 35,797 verses; Arabic search normalises tashkeel |

### Found while running E2E (fixed)

* **SW precached ~243 MB** (mp3/mp4/Bible JSON) → `QuotaExceededError` uncaught page errors → `publicExcludes` + 5 MB precache cap. ✅
* **`GET /api/feedback` 500** on the live schema (no `feedback.name`) → schema-agnostic allow-list projection; insert falls back without `name`. ✅ 🛠️ add the column.
* **`upgrade-insecure-requests`** made localhost/http dev & `next start` assets fail (`ERR_SSL_PROTOCOL_ERROR`) → removed (HSTS already enforces HTTPS in production). ✅
* **`alternates.canonical: "/"` on every page** told search engines every page was the home page → removed (per-route canonicals are the correct follow-up). ✅
* `exam-groups` logged an expected empty state with `console.error` → `console.warn`. ✅

### Manual actions required (🛠️)

Exact, ordered steps live in **`req.md`** (merge → quiz-answer migration → Confirm email → service-role key →
key rotation → git-history cleanup → `build-structuer` branch). The earlier SQL/env steps are done.

---

## 10. Round 2 (PR #463): findings fixed while burning down lint and console errors

| ID | Finding | Status |
|---|---|---|
| R-1 | **21 API routes returned caught exception text** (`errorMessage(err)`, provider/Supabase messages) to clients, against the project rule. | ✅ generic text + server-side logging; `__tests__/api/error-responses.test.ts` scans every `route.ts`. |
| R-2 | **Prompt-injection vector in `/api/chat`:** client message roles were cast straight to the model, so a caller could send `system` turns that override the bot. | ✅ `lib/chat-messages.ts` keeps only user/assistant (tests). |
| R-3 | **`cron/daily-summary` pushed the admin's "N unanswered reviews" to *every* subscriber** (`included_segments: ["All"]`). | ✅ `sendAdminNotification`. |
| R-4 | Notification crons reported success even when OneSignal rejected the request. | ✅ 502 on non-OK responses. |
| R-5 | **`/bible/favorites` showed nothing:** it read the whole Bible from an IndexedDB key that the per-book reader now deletes. | ✅ loads only the needed books via the chunk loader. |
| R-6 | Forms CSV export threw on rating answers (`number.replace`). | ✅ |
| R-7 | Quiz host stats summed `time_limit` (never set) → every question counted as 20 s; play page could dereference a null game state; "copy code" could copy `undefined`. | ✅ |
| R-8 | Timers (solo exam, quiz host) recreated their interval every second and ran side effects inside state updaters (double-fired in StrictMode); quiz host read a ref during render. | ✅ |
| R-9 | Settings page leaked `online`/`offline` listeners on every visit. | ✅ `useOnlineStatus` (`useSyncExternalStore`). |
| R-10 | Bible search: finishing a single-book load cancelled the in-flight full-Bible fetch for search. | ✅ derived state, stable deps. |
| R-11 | `/liturgies` shipped 41.7 MB of JS (all documents) to the client. | ✅ server-only data, one document per request from a prerendered `/api/liturgies/[index]` (29 KB page JS). |
| R-12 | Live site: `eval` blocked by CSP on every page (`docx` polyfills), doubleclick blocked, `_next/image` 400s, readings audio `src=""` 429s, Bible search crash, Node 25+ `localStorage` SSR warnings, Tailwind DEP0205. | ✅ (lazy `docx`, CSP hosts, `lib/kv-store.ts`, audio reset, Tailwind 4.3.5 …) — 106/106 E2E. |
| R-13 | Podium fell back to a non-existent `/placeholder.png` (404). | ✅ `/images/logo.webp`. |
| R-14 | Noto Sans Coptic loaded via a render-blocking Google Fonts `<link>`. | ✅ self-hosted with `next/font`. |

---

## 11. Round 3 (December 2026): findings of the full audit

| ID | Finding | Status |
|---|---|---|
| A-1 | **The join code of a quiz opened its answers.** `GET /api/quizzes/[id]/host-data` accepted the code that every player gets. | ✅ owner only; the code still opens a quiz made without an account (tests). |
| A-2 | Advisories in `axios`, `es-toolkit`, `parse5`. | ✅ `npm audit`: 0. |
| A-3 | **Katameros**: many days showed another day's readings, Holy Week had no hours, English was missing. | ✅ verified table, 2020–2060 complete, three languages, offline (`docs/KATAMEROS.md`). |
| A-4 | **Wrong speaker in the heart of the Liturgy**: prayers of reconciliation, parts of the Institution and litanies stood as the people's or the deacon's; about 850 lines in 159 decks. | ✅ rules in `scripts/liturgy/structure.mjs`, data extracted again, tests. |
| A-5 | Composition of the day's books: hours on feast nights, evening incense on weekdays of Lent, the wrong Theotokia at Vespers, no Kneeling prayer, a praise book in Holy Week. | ✅ taken from the decks' links; ten years of days checked. |
| A-6 | A deployment without the two public Supabase settings showed an empty page everywhere, the error page included. | ✅ only account features fail. |
| A-7 | Structured data of a parent page stayed on its child pages; `/en` named the Arabic address; the sitemap was written by hand. | ✅ one route list feeds everything. |
| A-8 | Every API route was read again: rate limit, body cap, origin check, session, admin check, generic errors, no user text in filters. | ✅ nothing else found. |
| A-9 | `'unsafe-inline'` for scripts in the CSP (M-5). Nonces would make every page dynamic and break saved pages offline. | 📌 open, issue #490. |
| A-10 | Rate limits count per server instance (C-4). | 📌 open: needs a shared store, issue #489. |
| A-11 | `NEXT_PUBLIC_RECAPTCHA_SECRET_KEY` (M-12) is still in the owner's local settings; no code reads it. | 🛠️ delete it, and rotate it if it is a real secret. |
| A-12 | When the server answered nothing (a dead connection), some pages waited for ever. | ✅ every request a reader waits for has a time limit; the readings come from the device after 4 seconds. A test refuses a bare `fetch`. |
| A-13 | The Agpeya opened on Prime for a moment at every hour, and chose Compline from 19:00 while the home page did from 18:00. | ✅ one rule (`lib/agpeya-hours.ts`); the name of the hour waits for the visitor's clock, the prayers that open every hour do not. |
| A-14 | Every page loaded the motion library and a 159 KB background; Agpeya and the Bible jumped while loading. | ✅ about 155 KB less per page, layout shift 0.014 or less on the eight pages measured (`scripts/perf-phone.mjs`). Text on slow phones is still late: issue #497. |
| A-15 | The new readings route packed the whole `public` folder (284 MB): Vercel refused the preview deployment. | ✅ literal paths, also for the synaxarium route; `postbuild` fails above 150 MB. |

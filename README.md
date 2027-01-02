<div align="center">

# أبونا فلتاؤس · Abouna Faltaous

**An offline-capable Coptic Orthodox web app — Bible, hymns, liturgies, readings, synaxarium, quizzes and an AI assistant — in Arabic, English and Coptic.**

[![CI](https://github.com/Peter-Eshak-Abdo/abona-faltaus/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Peter-Eshak-Abdo/abona-faltaus/actions/workflows/ci.yml)
[![Live](https://img.shields.io/badge/live-abona--faltaus.vercel.app-5C4538?style=flat-square)](https://abona-faltaus.vercel.app)
![Next.js](https://img.shields.io/badge/Next.js-16-000?style=flat-square&logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=000)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=fff)
![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=fff)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3FCF8E?style=flat-square&logo=supabase&logoColor=fff)
![PWA](https://img.shields.io/badge/PWA-offline--first-5A0FC8?style=flat-square&logo=pwa&logoColor=fff)
![Tests](https://img.shields.io/badge/tests-jest-C21325?style=flat-square&logo=jest&logoColor=fff)
![License](https://img.shields.io/badge/license-MIT-green?style=flat-square)

**[🌐 Open the site](https://abona-faltaus.vercel.app)** · **[📖 Bible dataset & API guide](docs/BIBLE_SUPABASE_GUIDE.md)** · **[🧭 CodeWiki](https://codewiki.google/github.com/peter-eshak-abdo/abona-faltaus)** · **[🤝 Contribute](CONTRIBUTING.md)** · **[🔒 Security](SECURITY.md)** · **[♿ Accessibility](ACCESSIBILITY.md)**

</div>

---

<div dir="rtl">

## 🇪🇬 نظرة عامة

**أبونا فلتاؤس** تطبيق ويب قبطي أرثوذكسي مجاني لخدمة الكنيسة، يعمل على الموبايل والكمبيوتر ويمكن تثبيته
كتطبيق واستخدامه **بدون إنترنت**:

- 📖 **الكتاب المقدس** كاملاً (٧٦ سفراً بالأسفار القانونية الثانية) بالتشكيل وبدونه، مع بحث عربي ذكي ومفضلة،
  ونسخة قبطية.
- ⛪ **القداسات** (الباسيلي، الغريغوري، الكيرلسي) و**الأجبية** و**التسبحة** مع وضع العرض على البروجكتور.
- 🎵 **الألحان** والترانيم والعظات بالصوت والهزات.
- 📅 **التقويم القبطي** وقراءات **القطمارس** اليومية و**السنكسار**.
- 🧠 **المسابقات**: فردية (التصحيح على السيرفر) وجماعية مباشرة بين الفرق.
- 🤖 **مساعد ذكي** للأسئلة العقائدية والطقسية وتحضير الدروس.

> الواجهة عربية أولاً (من اليمين لليسار)، ومتاحة أيضاً بالإنجليزية والقبطية.

</div>

---

## ✨ Features

| Area | What you get |
|---|---|
| 📖 **Bible** | Full Orthodox canon (76 books, 35,797 verses) with/without tashkeel, font sizing, favourites, verse selection, search, daily reading ("Bible in a year" plan). Works offline. |
| 🎵 **Media** | Hymns (*al7an*) by occasion with score images, chants (*tranim*), sermons (*3zat*), audio with Safari-friendly range requests. |
| ⛪ **Liturgy** | Agpeya hours, liturgies (Basil / Gregory / Cyril), Tasbeha, Kholagi, presentation mode for projectors. |
| 📅 **Calendar** | Coptic calendar engine, Katamaros readings (annual + fasts + feasts), Synaxarium. |
| 🧠 **Exams & quizzes** | Individual exams (server-verified answers) and real-time Kahoot-style group quizzes over Supabase Realtime, AI quiz generation. |
| 🤖 **AI** | Gemini-powered chat with patristic RAG (pgvector), lesson-note / slide / preparation generators, TTS, speech-to-text. |
| 👥 **Community** | Feedback & reviews, anonymous "Saraha" inbox for servants, church forms, articles. |
| 🧰 **For servants** | Lesson notebook, illustrations and films with questions, image prompts, class book, forms, question box, picture studio. |
| 🔔 | Web push (OneSignal), installable PWA, RTL-first UI. |

## 🏗️ Architecture

A guided tour of the code, written and drawn by CodeWiki: [codewiki.google](https://codewiki.google/github.com/peter-eshak-abdo/abona-faltaus).
Full map, data schemas and caching rules: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). State of the work and next steps:
[`docs/HANDOFF.md`](docs/HANDOFF.md).

```mermaid
flowchart LR
  subgraph Browser
    UI[React 19 UI<br/>next-intl · Tailwind 4]
    SW[Service Worker<br/>Workbox runtime caching]
    LF[(localForage / IndexedDB<br/>favourites · offline quizzes)]
  end
  subgraph Vercel["Next.js 16 (App Router)"]
    PX[proxy.ts<br/>i18n routing + Supabase session refresh]
    PG[app/&#91;locale&#93;/** pages]
    API[app/api/** route handlers<br/>rate-limit · validation · cron auth]
  end
  subgraph Supabase
    AUTH[Auth]
    DB[(Postgres + RLS<br/>bible_verses · quizzes · feedback …)]
    RT[Realtime]
    VEC[(pgvector<br/>orthodox_documents)]
  end
  AI[Gemini · Replicate · Groq/ElevenLabs]
  OS[OneSignal]

  UI --> PX --> PG
  UI -- fetch --> API
  UI -- anon key + RLS --> DB
  UI <-- realtime --> RT
  API --> DB
  API --> VEC
  API --> AI
  API --> OS
  SW <--> UI
  UI <--> LF
```

```text
app/
  [locale]/…            pages (ar default, en, cop) — most are client components
  api/…                 route handlers (see "API surface")
components/             feature components (bible/, quiz/, liturgies/, ui/ = shadcn)
lib/                    domain logic: coptic calendar, readings, bible utils, rate-limit, api-guard
messages/{ar,en,cop}.json   i18n strings
public/bible-json/      offline Bible source JSON; chunks/ (per-book, generated at build) is git-ignored
supabase/migrations/    idempotent SQL (RLS, indexes, search RPC)
__tests__/              Jest suites
scripts/                data builders, seeders, e2e-smoke.mjs
docs/                   ARCHITECTURE.md, HANDOFF.md, 200 edge cases, 200 stories, guides
```

## 🚀 Quick start

```bash
git clone https://github.com/peter-eshak-abdo/abona-faltaus.git
cd abona-faltaus
npm install --legacy-peer-deps      # some peers lag behind React 19 / TS 6
cp .env.example .env.local           # then fill in at least the Supabase values
npm run dev                          # http://localhost:3000
```

Requires **Node ≥ 20** with **npm 11** (Node 24 LTS recommended; CI uses Node 24 + npm 11 because the
lockfile's overrides are resolved by npm 11). Only the Supabase variables are mandatory; every AI/push integration is optional
and fails gracefully when its key is missing.

### Environment variables

| Variable | Scope | Required | Purpose |
|---|---|:-:|---|
| `NEXT_PUBLIC_SITE_URL` | public | recommended | Canonical origin for SEO + push links |
| `NEXT_PUBLIC_SUPABASE_URL` | public | ✅ | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | ✅ | Anon/publishable key (safe **only** with RLS on) |
| `SUPABASE_SERVICE_ROLE_KEY` | **secret** | for forms/saraha/cron | Bypasses RLS — server only |
| `CRON_SECRET` | **secret** | for cron | ≥16 chars; protects `/api/daily-*`, notifications. Unset ⇒ 401 |
| `NEXT_PUBLIC_GMAIL` | public | recommended | Admin identity (confirmed e-mail) + contact address |
| `GEMINI_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY` | secret | AI chat, quizzes, notes | Google AI |
| `REPLICATE_API_TOKEN` | secret | icon generator | Image generation |
| `GROQ_API_KEY`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY` | secret | speech-to-text | Transcription providers (first available wins) |
| `NEXT_PUBLIC_ONESIGNAL_APP_ID`, `ONESIGNAL_REST_API_KEY` | public / secret | push | Notifications |
| `GOOGLE_TAG_ID`, `GOOGLE_SITE_VERIFICATION` | server | optional | Analytics / Search Console |

> Anything prefixed `NEXT_PUBLIC_` ships to the browser. **Never** put a secret behind that prefix.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server (Turbopack); generates the Bible chunks first |
| `npm run build` | Production build (webpack, needed by the PWA plugin); `prebuild` generates the Bible chunks |
| `npm run bible:chunks` | Split `public/bible-json/*.json` into per-book chunks + index (content-hashed) |
| `npm run routes:layouts` | Regenerate per-route metadata layouts from `lib/route-metadata.ts` |
| `npm start` | Serve the production build |
| `npm run type-check` | `tsc --noEmit` |
| `npm run lint` | ESLint over the whole repo, `--max-warnings 0` (any warning fails) |
| `npm test` | Jest (guards, validation, routes, Bible data) |
| `node scripts/e2e-smoke.mjs` | Strict headless-Chrome sweep of every route, desktop + mobile (needs a running server) |
| `node scripts/optimize-images.mjs [--write]` | Recompress large images in `public/` (same names/sizes) |
| `scripts/clean-git-history.sh` | Dry-run/backup/rewrite tool to drop deleted media from git history (see the script header) |

### ⚡ How big data stays fast

- **Bible**: the reader downloads a 1 KB index plus only the open book (median ≈ 23 KB gzip) instead of a
  16 MB file; the rest is fetched only when search is opened. Chunks are cached by the service worker
  for offline reading.
- **Liturgies**: 387 small deck files in `public/liturgy-data`; the page loads the catalogue and only the decks the day
  needs, and the service worker keeps them for reading without a connection.

## 🗄️ Database setup

Apply the SQL in [`supabase/migrations/`](supabase/migrations) (Dashboard → SQL Editor, or
`supabase db push`); every file is idempotent. Notable ones:

- `20261206000000_bible_verses_read_only_and_search.sql` — `bible_verses` **public read-only**, indexes,
  Arabic `search_bible_verses` RPC.
- `20261207000000_quiz_answer_keys.sql` — moves quiz answers out of the public `quizzes.questions` into
  the RLS-protected `quiz_answer_keys` table (owner-only), with a trigger that keeps them split on every
  insert/update. Players never receive answers; grading happens in `/api/quizzes/[id]/submit-answer`.

`supabase/diagnostics/rls_audit.sql` lists every table's RLS status and policies.

## 📖 Use the Bible dataset in your own app

The Bible lives in `public.bible_verses` on Supabase and can be consumed read-only with just the public
anon key — `@supabase/supabase-js`, plain REST/cURL or Python.

```ts
import { createClient } from "@supabase/supabase-js";
const sb = createClient("https://YOUR_PROJECT_REF.supabase.co", "YOUR_ANON_KEY");

const { data } = await sb
  .from("bible_verses")
  .select("verse_number, vocalized_text")
  .eq("book_name", "50-John").eq("chapter_number", 3)
  .order("verse_number");

const { data: hits } = await sb.rpc("search_bible_verses", { search_query: "محبة", match_limit: 10 });
```

👉 Full schema, all 76 book keys, cURL/Python examples, pagination rules, the security model and
licensing notes: **[`docs/BIBLE_SUPABASE_GUIDE.md`](docs/BIBLE_SUPABASE_GUIDE.md)**.

## 🔌 API surface

| Route | Auth | Notes |
|---|---|---|
| `GET /api/bible/search?q=&limit=&offset=` | public, rate-limited | Arabic search via RPC; `limit ≤ 100` |
| `GET /api/bible-sync` | public, 6/min | Whole Bible grouped by book/chapter (CDN-cached) |
| `GET /api/readings`, `/api/synaxarium` | public | Katamaros / synaxarium for a Coptic date |
| `GET/POST/PATCH /api/community`, `/api/admin/community` | member / admin | Moderated posts, comments, prayers, reports |
| `GET /api/exam/individual/questions`, `POST …/verify` | public, rate-limited | Answer-free questions; grading on the server |
| `POST /api/quizzes/[id]/submit-answer` · `GET …/host-data` | player / owner (a guest quiz: its code) | Server-side grading; answers only for the host |
| `POST /api/chat`, `/api/tts`, `/api/generate*`, `/api/notes/*`, `/api/slides/*` | public, rate-limited + body-capped | AI endpoints |
| `POST /api/feedback`, `GET /api/feedback` | public | Public reviews never expose e-mail / user id |
| `GET/POST /api/forms`, `/api/saraha` | user session | Server-side ownership checks (service role) |
| `GET /api/admin/*` | admin | Confirmed admin e-mail |
| `GET /api/daily-verse`, `/api/daily-quote`, `/api/send-*`, `/api/cron/*` | `Bearer CRON_SECRET` | Fail closed if secret unset |

## 🔒 Security highlights

Row Level Security on public data · fail-closed cron auth with constant-time comparison · per-IP rate limits
and body-size caps on every unauthenticated expensive endpoint · allow-list HTML sanitiser for all
`dangerouslySetInnerHTML` · open-redirect-safe auth callback · strict security headers (CSP, HSTS,
`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`) · server-side quiz answer checking.
Report vulnerabilities as described in [`SECURITY.md`](SECURITY.md).

## 🧪 Quality gates

```bash
npm run type-check && npm run lint && npm test && npm run build
npx next start -p 3100 & BASE_URL=http://localhost:3100 node scripts/e2e-smoke.mjs
```

[GitHub Actions CI](.github/workflows/ci.yml) runs type-check, lint, unit tests, `npm audit` and the
production build on every push and pull request (no secrets needed). The E2E sweep fails on any console
error **or warning**, page error, unhandled rejection, CSP violation, failed request, missing media file,
missing `<h1>` or duplicate `<title>`, and drives the Bible reader + Arabic search, liturgy switching and
a server-graded quiz answer.

## 🚢 Deployment (Vercel)

1. Import the repo in Vercel; set the environment variables above for *Production* (and *Preview* if used).
2. `vercel.json` defines the cron schedules; set `CRON_SECRET` so Vercel Cron can authenticate.
3. In Supabase → Auth: enable **Confirm email**, add your site URL + `/api/callback` to the redirect allow-list.
4. Apply the SQL migrations.

## ♿ Accessibility

The app targets **WCAG 2.1 AA** in Arabic (RTL), English and Coptic across every liturgical theme:
skip link and landmarks, keyboard focus traps, live regions, reduced motion, a Reading Comfort Toolbar
(text size, line spacing, light/dark, keep-screen-awake) and theme contrast enforced by tests.
See **[ACCESSIBILITY.md](ACCESSIBILITY.md)** for the full statement, keyboard map, testing method,
known limitations and how to report a barrier.

## 🤝 Contributing

1. Fork, then branch from `main` (`feat/…`, `fix/…`).
2. Keep PRs focused; add/adjust tests in `__tests__/` for logic and security-relevant changes.
3. Run the quality gates above before pushing; fill in the PR template checklist.
4. Don't commit secrets, large binaries or generated files (`public/sw.js`, workbox bundles,
   `public/bible-json/chunks/`).
5. Full guide (Arabic + English): [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`Code of Conduct`](CODE_OF_CONDUCT.md).

## 📄 License

Code: [MIT](LICENSE) © Peter Eshak Abdo. Liturgical and scriptural texts, audio and images are used for
non-commercial church service; check the original publishers before redistributing them.

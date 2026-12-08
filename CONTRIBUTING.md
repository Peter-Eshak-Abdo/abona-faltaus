# 🤝 المساهمة في مشروع أبونا فلتاؤس · Contributing

مرحبًا بك، وشكرًا لرغبتك في خدمة الكنيسة معنا! ❤️
Thank you for helping! This guide is bilingual; the technical details are the same in both.

📄 متطلبات المشروع (PRD): [Notion](https://www.notion.so/PRD-212f6b54f81b806e96fbf7f92d64e6e9?source=copy_link)

---

## 1) التجهيز · Setup

```bash
git clone https://github.com/<your-user>/abona-faltaus.git
cd abona-faltaus
npm install --legacy-peer-deps
cp .env.example .env.local      # املأ القيم — fill in the values (see README → Environment)
npm run dev                     # http://localhost:3000
```

Node 22+ is recommended. Supabase tables and policies are created by the SQL files in
`supabase/migrations/` (run them in the Supabase SQL editor — they are idempotent).

## 2) طريقة العمل · Workflow

1. افتح Issue أولاً للمناقشة (إلا لو تصحيح بسيط). · Open or pick an issue first.
2. اعمل فرع من `main`: `fix/...`, `feat/...`, `perf/...`, `docs/...`
3. Commits صغيرة وواضحة بصيغة [Conventional Commits](https://www.conventionalcommits.org/):
   `fix(bible): ...`, `feat(quiz): ...`, `perf: ...`, `docs: ...`
4. افتح Pull Request واملأ القالب (Checklist). · Open a PR and fill in the template.

## 3) قبل فتح الـ PR · Before you open a PR

```bash
npm run type-check     # 0 errors
npm run lint           # must stay at 0 errors and 0 warnings (no eslint-disable)
npm test               # Jest — add a regression test with every bug/security fix
npm run build          # production build (webpack)

# Optional but recommended — strict browser sweep of every route (desktop + mobile):
npx next start -p 3100 &
BASE_URL=http://localhost:3100 node scripts/e2e-smoke.mjs
```

The E2E sweep fails on any console error **or warning**, page error, failed request, CSP violation,
missing media, missing `<h1>` or duplicate `<title>`. CI runs type-check, lint, tests, audit and
build on every PR.

## 4) قواعد الكود · Code rules

- **العربية أولاً (RTL)**: استخدم الخصائص المنطقية (`ms-`, `ps-`, `text-start`) لتعمل الصفحة يمين/يسار.
  Use logical CSS properties so RTL and LTR both work. UI strings go in `messages/{ar,en,cop}.json`.
- **Next.js 16**: read `node_modules/next/dist/docs/` before using framework APIs (e.g. `proxy.ts`
  replaced `middleware.ts`).
- **New page** → add its title/description to `lib/route-metadata.ts`, then `npm run routes:layouts`.
- **Security invariants** (must not break — details in [`CLAUDE.md`](./CLAUDE.md)):
  - only `NEXT_PUBLIC_*` reaches the browser; `supabaseAdmin` only in route handlers after an auth check;
  - unauthenticated routes that write data or cost money call `guardRateLimit` + `guardBodySize`;
  - never interpolate user text into PostgREST `.or()/.filter()`; render HTML only via `sanitizeHtml()`;
  - quiz answers never go to the client.
- **Large data** (Bible, liturgies) stays out of client bundles: load on demand
  (see `scripts/build-bible-chunks.mjs`, `/api/liturgies/[index]`).
- **Media**: don't commit large audio/video; host it externally and link it. Run
  `node scripts/optimize-images.mjs --write` for new images.

## 5) المحتوى الكنسي · Liturgical content

نصوص الكتاب المقدس والقداسات والألحان يجب أن تكون من مصدر معتمد — اذكر المصدر في الـ PR.
Biblical and liturgical texts must come from an approved source; cite it in the PR.

## 6) الأمان · Security

ثغرة أمنية؟ لا تفتح Issue عامة — راجع [SECURITY.md](./SECURITY.md).
Found a vulnerability? Don't open a public issue — see [SECURITY.md](./SECURITY.md).

By contributing you agree that your contributions are licensed under the [MIT License](./LICENSE)
and to follow our [Code of Conduct](./CODE_OF_CONDUCT.md).

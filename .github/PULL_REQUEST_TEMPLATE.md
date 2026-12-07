## What & why
<!-- What does this change and why? Link the issue: Closes #123 -->

## Type
- [ ] fix
- [ ] feat
- [ ] perf
- [ ] security
- [ ] docs / chore / refactor

## Checklist
- [ ] `npm run type-check` — 0 errors
- [ ] `npm run lint` — 0 errors, 0 warnings (no new `eslint-disable`)
- [ ] `npm test` — passing; a regression test is added for every bug/security fix
- [ ] `npm run build` — succeeds
- [ ] UI checked in Arabic (RTL) **and** English (LTR), desktop **and** mobile
- [ ] `BASE_URL=http://localhost:3100 node scripts/e2e-smoke.mjs` — clean (0 console errors/warnings, 0 failed requests)

## Security & data (see CLAUDE.md "Critical invariants")
- [ ] No secret reaches the browser (only `NEXT_PUBLIC_*`); `supabaseAdmin` used only after an auth/ownership check
- [ ] New unauthenticated route that writes data or costs money → `guardRateLimit` + `guardBodySize`
- [ ] No user text interpolated into PostgREST `.or()/.filter()`; HTML only via `sanitizeHtml()`
- [ ] Quiz answers stay server-side
- [ ] SQL changes are idempotent files in `supabase/migrations/` and are listed below for manual apply

## Migrations to apply manually
<!-- e.g. supabase/migrations/2026xxxx_name.sql — or "none" -->

## Screenshots
<!-- Before / after, for UI changes. -->

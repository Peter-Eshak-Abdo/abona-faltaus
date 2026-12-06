# Security Policy · سياسة الأمان

## Supported versions

This is a continuously deployed web app. Only the latest deployment of `main`
(<https://abona-faltaus.vercel.app>) receives security fixes.

## Reporting a vulnerability · الإبلاغ عن ثغرة

**Please do not open a public issue for security problems.** · **من فضلك لا تفتح Issue عامة.**

Report privately through GitHub:
**[Security → Report a vulnerability](https://github.com/Peter-Eshak-Abdo/abona-faltaus/security/advisories/new)**
(private vulnerability reporting).

Please include:

- the affected URL / API route and what an attacker could do;
- steps or a minimal proof of concept (please use your own test data and account);
- any logs, request/response samples, or screenshots.

What to expect:

| Step | Target |
|---|---|
| Acknowledgement | within 3 days |
| Triage & severity | within 7 days |
| Fix for high/critical issues | as soon as possible, usually within 14 days |

We will credit you in the advisory unless you prefer to stay anonymous.

## Scope

In scope: the web app and its API routes (`/api/**`), authentication/authorization, Supabase
row-level-security exposure through the public (anon) key, stored/reflected XSS, quiz-answer
leakage, rate-limit bypasses on paid endpoints (AI, TTS, STT), open redirects, secrets exposure.

Out of scope: denial of service by volume, social engineering, findings that require a
compromised device or browser, missing best-practice headers without a concrete impact, and
third-party services (Supabase, Vercel, OneSignal, Google) themselves.

Please test responsibly: don't access, modify, or delete other users' data, and don't run
automated scanners at a volume that disrupts the service.

## How the project protects data (for contributors)

The rules every change must keep are listed in
[`CLAUDE.md` → Critical invariants](./CLAUDE.md#critical-invariants-do-not-break), and the
latest audit is in [`AUDIT_REPORT.md`](./AUDIT_REPORT.md). In short:

- Only `NEXT_PUBLIC_*` variables reach the browser; the service-role key is used only in route
  handlers after an auth/ownership check.
- Every Supabase table has RLS; the Bible table is public read-only.
- Unauthenticated routes that write data or cost money are rate-limited and body-size-capped.
- Quiz answers are graded server-side and never sent to players.
- User-supplied HTML is rendered only through an allow-list sanitizer.

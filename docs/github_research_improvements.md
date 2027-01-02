# Open source we looked at, and what we took

Searched on GitHub (`gh search repos`, `gh search code`, `gh api repos/…`) in December 2026 – January 2027. Stars and last
push are as of 2 January 2027. **Rule:** a package is added only when it is actively maintained, MIT / Apache-2.0 / ISC, small,
and better than the few lines it replaces. Liturgical data is never copied from a project without a source a priest can check.

## Integrated

| Repository | Stars · licence · last push | The problem it solves here | How it is used |
| --- | --- | --- | --- |
| [clauderic/dnd-kit](https://github.com/clauderic/dnd-kit) | 18,310 · MIT · 2027‑01 | Ordering the shortcuts and the home page by touch, mouse **and keyboard**, with announcements for screen readers | `@dnd-kit/core`, `sortable`, `utilities` in `/customize` only (loaded with that page) |
| [electric-sql/pglite](https://github.com/electric-sql/pglite) | 16,505 · Apache‑2.0 · 2027‑01 | Testing migrations and row level security on a real Postgres without a server | `scripts/db/*.test.mjs`, and the backend of `scripts/e2e-ministry.mjs` and `e2e-moderation.mjs` (development only) |
| [GoogleChrome/workbox](https://github.com/GoogleChrome/workbox) | 13,097 · MIT · 2026‑12 | Precache, runtime caches, clean updates | Already here through next-pwa; `worker/index.ts` owns the navigations |
| [localForage/localForage](https://github.com/localForage/localForage) | 25,782 · Apache‑2.0 · 2024‑07 | IndexedDB storage for the class book and the lesson notebook | Already here, behind `lib/kv-store.ts` |

## Ideas taken, code written here

| Repository | Stars · licence | What we learned | Where |
| --- | --- | --- | --- |
| [khmyznikov/pwa-install](https://github.com/khmyznikov/pwa-install) | 1,002 · MIT | Different help for each platform, never before the first tap | `components/PwaManager.tsx`, `lib/platform.ts` |
| [JacobDB/pwa-install-prompt](https://github.com/JacobDB/pwa-install-prompt), [ryxxn/pwa-install-prompt](https://github.com/ryxxn/pwa-install-prompt) | 129 · MIT, 24 · MIT | The three-step picture for iPhone ("Share → Add to Home Screen") | the same |
| [vercel/satori](https://github.com/vercel/satori), [bubkoo/html-to-image](https://github.com/bubkoo/html-to-image) | 14,348 · MPL‑2.0, 7,281 · MIT | Both turn HTML into a picture. Satori now writes right to left, but lines that mix directions around inline elements are not reordered yet (its README), and the fonts must be handed to it; `html-to-image` depends on each browser's `foreignObject`. The studio draws on a canvas itself: the same picture on every phone, offline, without a library | `lib/verse-card.ts`, `lib/studio/` |
| [LDNOOBW/List-of-Dirty-…-Words](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) | 3,508 · CC‑BY‑4.0 | Its Arabic list is short, and blocks words the Bible uses. Ours is written for Egyptian Arabic and checked against the whole Bible by a test | `lib/community/moderation.ts` |
| [jo3-l/obscenity](https://github.com/jo3-l/obscenity), [2Toad/Profanity](https://github.com/2Toad/Profanity) | 197 · MIT, 153 · MIT | Undoing disguises (repeated letters, signs between letters) before matching | the same |
| [yjs/yjs](https://github.com/yjs/yjs) | 23,249 · MIT | Merging two copies without a winner. A class needs less: the last change of each record (name, mark, visit) wins, which is forty lines | `mergeClass` in `lib/class-room.ts` |
| [surveyjs/survey-library](https://github.com/surveyjs/survey-library), [formbricks/formbricks](https://github.com/formbricks/formbricks), [heyform/heyform](https://github.com/heyform/heyform) | 4,962 · MIT, 13,479 · mixed, 9,149 · AGPL‑3.0 | Checks on the server as well as the page, a receipt, statuses for answers | `lib/church-forms.ts`, `components/forms/` |
| [pierresaid/katameros-api](https://github.com/pierresaid/katameros-api), [katameros-web-app](https://github.com/pierresaid/katameros-web-app) | 46 · MIT, 9 · MIT | The structure of the annual, Lent and Pentecost lectionaries | `docs/KATAMEROS.md` names our own source |
| [abanobmikaeel/coptic.io](https://github.com/abanobmikaeel/coptic.io) | 25 · MIT | A public calendar API, useful to compare dates | compared by hand, not called |
| [dbishai/orthodox-presenter](https://github.com/dbishai/orthodox-presenter) | 14 · MIT | Presenter view for a deacon's screen | `/liturgies` reader |

## For later

| Repository | Stars · licence | When it is worth it |
| --- | --- | --- |
| [upstash/ratelimit-js](https://github.com/upstash/ratelimit-js), [node-rate-limiter-flexible](https://github.com/animir/node-rate-limiter-flexible) | 2,058 · MIT, 3,614 · ISC | Our limits are kept by each server instance (the database has its own, hard ones for every public write). A Redis store gives one count for all; it needs an account |
| [serwist/serwist](https://github.com/serwist/serwist) | 1,516 · MIT | The successor of next-pwa with Turbopack support, when the webpack build goes |
| [dexie/Dexie.js](https://github.com/dexie/Dexie.js), [jakearchibald/idb](https://github.com/jakearchibald/idb) | 14,736 · Apache‑2.0, 7,462 · ISC | If localForage stays without releases |
| [atlassian/pragmatic-drag-and-drop](https://github.com/atlassian/pragmatic-drag-and-drop) | 12,812 · Apache‑2.0 | Long lists; weaker on touch and keyboard today |
| [scrollmapper/bible_databases](https://github.com/scrollmapper/bible_databases) | 1,761 · MIT | Cross references between verses (its Arabic text is not the one of our Church) |

## Searched without a useful result

- *Sunday-school attendance*: a handful of repositories with one star or none, no licence, and children's data without access
  rules. Built here instead (`/class-coordinator`).
- *Coptic calendar libraries* ([markrofail/coptic-calendar](https://github.com/markrofail/coptic-calendar), 1 · Unlicense): our engine has
  its own tests (`__tests__/lib`).
- *Patristic quotes in Arabic*: nothing with a licence and sources. The site keeps its own table (`fathers_quotes`).

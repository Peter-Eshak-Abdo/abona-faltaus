# Architecture

What runs where, where the data lives, and which rule decides what. Commands and coding rules: `CLAUDE.md`.
State of the work and next steps: `docs/HANDOFF.md`.

## System map

```
                     Browser (ar default · en · cop)
  pages app/[locale]/** ── lib/* (calendar, Bible, books, search) ── IndexedDB: outbox, drafts, favourites
        │                          │
        │                   Service worker  worker/index.ts + Workbox
        │                   (pages, caches, push, sending queued changes)
        ▼                          ▼
  proxy.ts (language + session) ── Vercel ── app/api/** ──┬─ Supabase (auth, tables with RLS, pgvector)
                                      │                   ├─ Gemini, Azure Speech, Groq … (lib/ai, lib/tts)
                                      │                   ├─ Resend or SMTP (owner's e-mails, lib/mailer.ts)
                                      │                   └─ OneSignal (push)
                                      └─ static files: public/bible-json/chunks, public/liturgy-data, public/data
  Vercel Cron + GitHub Actions ── cron routes (Bearer CRON_SECRET) ── OneSignal
```

Prayers, readings, the Bible and the calendar need neither account nor database: they are static files plus rules that
run in the browser. Supabase serves accounts, community, reviews, quizzes, forms, anonymous questions and the assistant's
sources.

## The day

Everything liturgical starts from one civil date in Cairo (`lib/egypt-date.ts`).

| Question | Answered by |
| --- | --- |
| Coptic date | `lib/coptic-date.ts` (Julian day numbers, epoch 1825030) |
| Season, tune, fast, occasion, hours before the Mass, Aspasmos | `getLiturgicalDay(date)` in `lib/coptic-liturgical-engine.ts` |
| Readings | `resolveKatameros()` in `lib/katameros/lectionary.ts`; rules and open questions in `docs/KATAMEROS.md` |
| Which decks make today's Mass / praise book | `composeMassBook()` / `composeTasbehaBook()` in `lib/liturgies/books.ts` |
| Colours of the season | `lib/liturgical-themes.ts` → generated `app/liturgical-themes.css` |

Precedence when two things meet: feasts of the Lord and fixed feasts, then the movable season, then the Sunday, then the
weekday. Carnival Sunday gives way to a fixed feast.

## Liturgical data

### Prayers: `public/liturgy-data`

387 decks of the parish of St. Mary, Elnozha (Cairo), extracted by `scripts/liturgy/extract-elnozha.mjs`.

```ts
catalog.json      { version, generatedFrom, decks: { id, title, folder, path, slides, sections, verses, roles }[] }
decks/<id>.json   { id, title, folder, path, slides, sections: Section[], links: { label, deck, afterSection }[] }
Section           { id: "<deck>-<n>", title: { arabic }, speaker, type, start_slide, rubric?, verses: Verse[] }
Verse             { slide_number, arabic?, coptic?, coptic_arabic? }        // coptic: Unicode; coptic_arabic: in Arabic letters
speaker           "priest" | "deacon" | "people" | "reader" | "all"
```

**Who speaks** (`scripts/liturgy/structure.mjs`), strongest first:

1. a cue at the head of the same box: «يكمل الكاهن: …», «يقول الشعب: …»; it holds for its own words;
2. the colour of the text: blue is the deacon, yellow the people; the priest has none;
3. the last cue that stood alone, or the heading (hymn → people, lesson → reader, litany or prayer → priest);
4. in a prayer, uncoloured words after a coloured answer are the priest's again.

Never correct a role by hand in the JSON: change the rule, extract to another directory, compare, then replace.

```bash
ELNOZHA_OUT=/tmp/new node scripts/liturgy/extract-elnozha.mjs "<folder of the PowerPoint files>"
```

**How a book is composed** (`lib/liturgies/books.ts`). The order comes from the links and notes inside the decks, not from
memory. `BookPart.sections` takes only some sections of a deck (a feast's own Psali, for example); `resolveLinks()` maps a
slide's link to a part of the same book, to today's reading, or drops it when it belongs to another weekday.
`__tests__/lib/liturgy-books.test.ts` composes every kind of day in ten years and checks it against the decks' links.

### Readings: `public/data/katameros.json`

References only; the words come from the site's own Bibles. Format in `docs/KATAMEROS.md`. A psalm carries the number of
our Arabic Bible (Hebrew numbering).

### Bible: `public/bible-json`

Sources → `scripts/build-bible-chunks.mjs` (before each build) → `chunks/<ar|en|cop>/index.json` + one file per book, with
`?v=<hash>`. Book positions 0–66 are stored in people's favourites and never move; the deuterocanonical books follow.

### Verse of the day: `public/data/daily-verses.json`

`{ version, verses: { id, ref, refEn, refCoptic, refs, ar, en, coptic }[], retired: […] }`, made from `assets/random.xls`.
The same date gives the same verse everywhere.

### Synaxarium: `data/synaxarium`

366 day files, served by `/api/synaxarium`.

## Supabase

Migrations are in `supabase/migrations`. They can be run twice, and **are run by hand in the dashboard**; the code answers
politely when a table is missing.

| Area | Tables | Who may do what |
| --- | --- | --- |
| Bible search | `bible_verses` | everyone reads; nobody writes |
| Quizzes | `quizzes`, `quiz_groups`, `quiz_responses`, `game_state`, `quiz_answer_keys`, `trashed_quizzes` | answers only in `quiz_answer_keys`, read by the owner; a trigger strips them from `quizzes` |
| Community | `community_posts`, `community_comments`, `community_prayers`, `community_reports`, `community_bans` | no access with the public key; `/api/community` uses the service role after checking the session |
| Reviews | `reviews`; older `feedback` (admin page only) | one per account |
| Accounts | `profiles`, `bible_favorites`; settings live in the auth metadata | own rows |
| Forms, questions | `church_forms`, `church_form_responses`, `saraha_links`, `saraha_messages` | strangers write only through database functions, which check and limit; answers are read by the owner and the named servants, messages by the box's owner |
| Class book, lessons | `class_rooms`, `lesson_notes` | a class: its owner and the servants the owner names; lessons: own rows only |
| Assistant | `orthodox_documents` (pgvector), `conversations`, `messages` | own rows; documents through a function |
| Notifications | `daily_verses_pool`, dedupe ledger | server only |

`scripts/db/*.test.mjs` run the policies of reviews, community, questions and the ministry tools on a real Postgres inside Node (PGlite), as
part of `npm test`.

## A request's way through the server

`proxy.ts` chooses the language and refreshes the session (never for `/api`). A route handler then:
`guardRateLimit` + `guardBodySize` (or `guardMutation`, which also refuses other sites; `guardAiRequest`, which adds a daily
limit) → session, `isAdminUser` or `verifyCronAuth` → zod → work → a general message on failure, details in the log.

Community text: `moderate()` in `lib/community/moderation.ts` gives *block* (never stored), *review* (an admin decides) or
*pass* (comments appear, posts still wait). A cry for help is always stored, answered with people to call, and mailed as urgent.

AI: every call goes through `lib/ai/model-router.ts` (`docs/AI_MODEL_ROUTER.md`). Push: `docs/NOTIFICATIONS.md`.

## Offline

`worker/index.ts` answers every navigation; Workbox answers files (rules in `next.config.js`).

| Kept | Cache | Rule |
| --- | --- | --- |
| Pages: `CORE_PAGES` at install, others when opened | `pages-cache` | network first, saved copy when offline, slow or 5xx (`lib/offline/pages.ts`) |
| `_next/static` | `next-static-cache` + precache | cache first |
| Bible books | `bible-chunks` | cache first; the address holds a hash |
| Decks | `liturgy-data` | saved copy at once, refreshed behind it |
| Readings, synaxarium, daily verse, search answers | `orthodox-data-cache` | same |
| Hymns (R2, archive.org) | `hymn-audio-v2` | cache first, whole files only |
| Other JSON, pictures, fonts | `static-json-cache`, `static-assets-cache`, `local-fonts` | – |
| Account, admin, other API answers, Supabase | none | network only |

- Today's Mass, praises and readings are saved ahead when a page is opened (`keepToday()`, `lib/offline/today.ts`).
- The class book and the lesson notebook are written on the device first (`lib/kv-store.ts`) and then to the account; a class changed in two
  places is merged record by record (`mergeClass`). The studio and the layout settings need no connection at all.
- Settings → "Save all" downloads each section and then checks the real files (`lib/offline-library.ts`).
- Changes made offline wait in IndexedDB (`lib/offline/background-sync.ts`) and are sent with an `Idempotency-Key`; every
  route behind `sendOrQueue` accepts the same key twice.

## Search engines

`lib/route-metadata.ts` holds title, description, canonical, `noindex` and hidden `<h1>` per route; `npm run routes:layouts`
writes the layouts. `app/sitemap.ts` and `app/robots.ts` read the same list. Structured data: `lib/structured-data.ts`.
Sharing pictures: `scripts/make-share-images.mjs`.

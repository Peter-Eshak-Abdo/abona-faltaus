# 200 edge cases

Each row names the check that proves it: `file` › words of the test's title. `__tests__/docs/coverage.test.ts` fails when a
cited check disappears, so this list cannot drift away from the code. How to run the checks: `CLAUDE.md`, "Commands".

Files under `__tests__/` run with `npm test`; files under `scripts/e2e-*` run in a real browser against a production build.

## Calendar, date and time

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E001 | The visitor opens the site at 23:30 UTC on 6 January, when Cairo is already on the 7th | The Nativity is shown, not its eve | `__tests__/lib/liturgical-themes.test.ts` › uses Cairo's date, not UTC |
| E002 | Midnight passes in Cairo but not in UTC | The verse of the day changes at Cairo's midnight | `__tests__/lib/daily-verse.test.ts` › rolls over at Cairo midnight, not UTC midnight |
| E003 | A Gregorian leap year follows (2027 → 2028) | Nayrouz falls on 12 September and the little month has 6 days | `__tests__/data/integrity.test.ts` › puts Nayrouz on 11 September |
| E004 | Any day between 2020 and 2031 is converted to Coptic and back | The same day returns | `__tests__/data/integrity.test.ts` › round-trips every day from 2020 to 2031 |
| E005 | The page was built weeks ago and is opened today | It opens on the visitor's day, not on the build day | `scripts/e2e-design.mjs` › pages of the day open on the visitor's day, weeks after the build |
| E006 | A page that depends on today is rendered on the server | It waits for the browser's date, so nothing false is shown first | `__tests__/lib/today-pages.test.ts` › pages that open on today's date wait for the browser |
| E007 | A client sends a Coptic month and day that do not match the date | They are ignored; the server derives them | `__tests__/lib/liturgical-engine.test.ts` › legacy context ignores client-supplied Coptic month/day |
| E008 | The readings are asked for with no date, or with "2026-13-45" | A clear refusal, nothing computed | `__tests__/api/readings-get.test.ts` › rejects a missing or malformed date |
| E009 | The 6th of the little month (once in four years) | It has a synaxarium day like any other | `__tests__/data/integrity.test.ts` › has one day file for each of the 366 days |
| E010 | Kiahk has only three Sundays before the Nativity | The first of the four Sundays is read in Hator | `__tests__/lib/katameros.test.ts` › reads the four Sundays of Kiahk before the Nativity |

## The Church's year

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E011 | A feast of the Lord falls on a Sunday | The feast's readings are taken, not the Sunday's | `__tests__/lib/katameros.test.ts` › a feast and a Sunday or a season on the same day |
| E012 | The Annunciation falls inside the Great Fast | Festive rite of the feast, not the rite of Lent | `__tests__/lib/liturgical-engine.test.ts` › Annunciation inside Lent overrides the Lenten rite |
| E013 | The Nativity comes after a leap year | The shifted date and its paramoun of one to three days are right | `__tests__/lib/liturgical-engine.test.ts` › Nativity cycle incl. the shifted year and extended paramouns |
| E014 | The 29th of the month falls inside the fast of the Nativity or the Apostles | The monthly feast stays festive | `__tests__/lib/liturgy-books.test.ts` › keeps the 29th festive inside the fasts of the Nativity and the Apostles |
| E015 | Carnival Sunday and the feast of the Presentation meet (15 February 2026) | The feast is not hidden by the Sunday | `__tests__/lib/liturgical-engine.test.ts` › 2026 movable cycle |
| E016 | 24 Bashans falls inside the Holy Fifty Days | The decks of the feast inside the Fifty Days are used | `__tests__/lib/liturgy-books.test.ts` › has Carnival Sunday's own service and the decks of 24 Bashans inside the Fifty Days |
| E017 | A Wednesday inside the Fifty Days | No fast is announced | `__tests__/lib/liturgical-engine.test.ts` › weekly Wednesday/Friday fast outside the Fifty Days |
| E018 | Every day until the year 2060 is asked for its readings | None is without a complete set | `__tests__/lib/katameros.test.ts` › finds complete readings for every day of 2020-2060 |
| E019 | Holy Week has hours in place of the usual services | The hours are shown, with the basin before the elevation on Thursday | `__tests__/lib/katameros.test.ts` › gives Holy Week its hours |
| E020 | A weekday of the Great Fast has prophecies, some from the rest of Daniel | They are all shown | `__tests__/lib/katameros.test.ts` › gives the prophecies of the Great Fast, the rest of Daniel included |
| E021 | A theme exists that no day ever shows | Impossible: every one is reached within two years | `__tests__/lib/liturgical-themes.test.ts` › every theme key is reachable within two years |

## Mass, praises and incense

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E022 | The nights of the Nativity and the Resurrection | No hours before the Mass | `__tests__/lib/liturgy-books.test.ts` › has no hours on the nights of the Nativity and the Resurrection |
| E023 | Pentecost | The Third Hour only, and the Kneeling prayer in the evening | `__tests__/lib/liturgy-books.test.ts` › puts the evening of the Resurrection after its Mass |
| E024 | Palm Sunday | The Third and Sixth hours come before the Mass | `__tests__/lib/liturgy-books.test.ts` › prays the Third and Sixth hours before the Mass of Palm Sunday |
| E025 | A weekday evening of the Great Fast | No raising of evening incense | `__tests__/lib/liturgy-books.test.ts` › raises the evening incense of Lent for the Sundays only |
| E026 | Monday to Friday of Holy Week | No midnight praise book; the hours take its place | `__tests__/lib/liturgy-books.test.ts` › has none from Monday to Friday of Holy Week |
| E027 | The second day of the Theophany | No blessing of the water | `__tests__/lib/liturgy-books.test.ts` › blesses the water before matins at the Theophany and not on its second day |
| E028 | Vespers praise on the evening before a Sunday | The Theotokia of the evening it is prayed on | `__tests__/lib/liturgy-books.test.ts` › shows in the vespers praise the Theotokia of the evening it is prayed on |
| E029 | A Watos day | Watos psali and Aspasmos, never the Adam ones | `__tests__/lib/liturgy-books.test.ts` › gives a feast its own Psali, Adam or Watos by the weekday |
| E030 | Matins of the Nativity, Theophany or Resurrection | No morning doxology | `__tests__/lib/liturgy-books.test.ts` › does not sing the morning doxology on the three nights |
| E031 | Kiahk, the Great Fast, the Nativity fast | Each takes its own Theotokia | `__tests__/lib/liturgy-books.test.ts` › takes the Theotokia of the season |
| E032 | Distribution of the fast of St. Mary on another day | Not used outside her fast | `__tests__/lib/liturgy-books.test.ts` › keeps St. Mary's distribution for her fast |
| E033 | Two decks link to the same prayer | It appears once in the book | `__tests__/lib/liturgy-books.test.ts` › never repeats a deck in one book |
| E034 | A slide says "the priest continues:" and then his words in the same box | The words are the priest's | `__tests__/data/liturgy-roles.test.ts` › in every deck a line that names its speaker is given to that speaker |
| E035 | The priest goes on without a cue after the deacon's coloured line | His words are not left to the deacon or the people | `__tests__/data/liturgy-roles.test.ts` › is the priest's |
| E036 | A "back to the prayer" button lies on a slide | It is not read as part of the prayer | `__tests__/data/liturgy-roles.test.ts` › the slides' back button is not part of any prayer |
| E037 | Old decks hold Coptic typed in a font encoding | It is converted to real Coptic letters | `__tests__/lib/coptic-legacy.test.ts` › detects the layout from the font name |
| E038 | A combining line stands before or after its letter in old fonts | It follows its letter in Unicode | `__tests__/lib/coptic-legacy.test.ts` › converts the CS layout with jinkim and overline |
| E039 | An Arabic text passes through the Coptic converter | It is untouched | `__tests__/lib/coptic-legacy.test.ts` › leaves Unicode Coptic and ordinary text untouched |

## Readings and Bible

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E040 | A reference runs over the end of a chapter, or is a list of verses | Read whole, in order | `__tests__/lib/katameros.test.ts` › reads references: ranges, to the end, lists, over a chapter |
| E041 | The Coptic joins a verse to the next one | It is shown once | `__tests__/lib/katameros.test.ts` › keeps the order of the psalm verses |
| E042 | A reference of the lectionary does not exist in one of the Bibles | Impossible: all are checked | `__tests__/lib/katameros.test.ts` › every reference of the table exists, whole |
| E043 | Psalm numbering differs between the texts | Verses that stand side by side say the same | `__tests__/lib/bible-chunks.test.ts` › stands under the Arabic verse that says the same |
| E044 | A chapter is missing from the Coptic | It keeps its place, empty, and the others do not move | `__tests__/lib/bible-chunks.test.ts` › never points outside the Arabic Bible |
| E045 | 154 verses are absent from the manuscripts | Shown as lacunae, no new ones appear | `__tests__/data/integrity.test.ts` › keeps the 154 verses absent from the manuscripts |
| E046 | The stored last place names a book that does not exist | It is ignored | `__tests__/lib/design-system.test.ts` › ignores a stored place that does not exist |
| E047 | A favourite was stored before the deuterocanonical books were added | It still opens the same verse | `__tests__/data/bible-source.test.ts` › book indices of the original 66 entries never move |
| E048 | "Next" on the last chapter, "previous" on the first | The reader stops; it does not wrap | `__tests__/lib/design-system.test.ts` › steps across books and stops at both ends |
| E049 | Revelation asked for in the 76-book file | It is there with 22 chapters | `scripts/e2e-user-stories.mjs` › Revelation is there, whole, and closes the New Testament |
| E050 | The first visit opens the Bible | A small index and one book are loaded, not the whole Bible | `__tests__/lib/bible-chunks.test.ts` › initial payload is tiny compared with the monolith |
| E051 | Verses of several chapters are selected | Each is cited | `__tests__/lib/design-system.test.ts` › cites every selected verse |
| E052 | Older app versions stored another shape of settings | Understood; the page never ends with no text | `__tests__/lib/bible-chunks.test.ts` › understands what older versions stored |

## Search and Arabic text

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E053 | The query has tashkeel, the text has none, or the reverse | They match | `__tests__/lib/arabic-search.test.ts` › strips tashkeel so vocalized and plain text match |
| E054 | "إبراهيم" written "ابراهيم", "رحمة" written "رحمه" | They match | `__tests__/lib/arabic-search.test.ts` › folds hamza forms, ya and ta marbuta |
| E055 | The query holds tatweel or many spaces | They are ignored | `__tests__/lib/arabic-search.test.ts` › removes tatweel and collapses whitespace |
| E056 | A chapter is typed in Arabic-Indic or Persian digits | Read as numbers | `__tests__/lib/arabic-search.test.ts` › maps Arabic-Indic and Persian digits to ASCII |
| E057 | The query is empty, one letter or spaces | No request to the database | `__tests__/api/routes.test.ts` › returns an empty result for empty / 1-char / whitespace-only queries |
| E058 | The query contains %, _ or a backslash | They are letters, not wildcards | `__tests__/lib/arabic-search.test.ts` › escapes %, _ and backslash |
| E059 | The query is thousands of letters long | It is cut | `__tests__/api/routes.test.ts` › caps very long queries |
| E060 | limit=-5 or offset=abc | Clamped to the allowed range | `__tests__/api/routes.test.ts` › clamps limit/offset and tolerates garbage numbers |
| E061 | The search function is missing from the database | A slower search answers | `__tests__/api/routes.test.ts` › escapes LIKE wildcards in the fallback path |
| E062 | Both ways of searching fail | A general message; the details stay in the log | `__tests__/api/routes.test.ts` › returns a generic 500 |

## Verse of the day and the picture

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E063 | The spreadsheet holds a book that is not in the Bible | Refused, with the reason written down | `__tests__/lib/daily-verse.test.ts` › rejects unknown books and malformed verses |
| E064 | The same verse appears twice, once without tashkeel | One is kept | `__tests__/lib/daily-verse.test.ts` › drops exact and diacritic-only duplicates |
| E065 | A cycle ends and the next begins | Never the same verse two days running | `__tests__/lib/daily-verse.test.ts` › never shows the same verse two days in a row |
| E066 | A verse has no whole Coptic text | It leaves the rotation but opens for those who saved it | `__tests__/lib/daily-verse.test.ts` › keeps the verses without a whole Coptic text |
| E067 | The pool is empty | No crash | `__tests__/lib/daily-verse.test.ts` › handles an empty pool |
| E068 | The visitor closes the share sheet | Treated as "changed my mind", no error | `__tests__/lib/daily-verse.test.ts` › uses the share sheet when there is one |
| E069 | The browser cannot share | The text is copied | `__tests__/lib/daily-verse.test.ts` › copies when sharing is unavailable or refused |
| E070 | A verse of one short line, and one of twenty lines | Letters as large as fit, always inside the frame | `__tests__/lib/verse-card.test.ts` › a short verse gets the largest letters |
| E071 | One word is wider than the picture | It gets its own line and is not lost | `__tests__/lib/verse-card.test.ts` › wraps between words, keeps every word |
| E072 | The last line would hold one word | The lines are balanced | `__tests__/lib/verse-card.test.ts` › balances the lines |
| E073 | Three languages at once, too long to read | Refused with a message; never cut | `__tests__/lib/verse-card.test.ts` › three languages share one picture |
| E074 | Square, story and wide pictures | The logo is at the top left in each | `scripts/e2e-content.mjs` › logo at the top left |

## Offline and connection

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E075 | The app is opened from cold in airplane mode | Every core page opens with its content | `scripts/e2e-offline-core.mjs` › offline checks passed |
| E076 | An iPhone does the same | It opens with content | `scripts/e2e-next-stage.mjs` › Cold start in Airplane Mode with an iPhone profile |
| E077 | A page never saved is asked for offline | The offline page, with a heading and a way on | `__tests__/lib/offline-pages.test.ts` › falls back to the offline page only for an address that was never saved |
| E078 | An English reader opens / offline | The English pages | `__tests__/lib/offline-pages.test.ts` › opens the English pages for an English reader who starts at / |
| E079 | An account page is asked for offline | It is never kept on the device | `__tests__/lib/offline-pages.test.ts` › never keeps account or administration pages |
| E080 | The server answers 500 while a copy is saved | The saved page is shown | `__tests__/lib/offline-pages.test.ts` › uses the saved page when the server is broken or too slow |
| E081 | The server answers 500 and nothing is saved | The server's own page is shown | `__tests__/lib/offline-pages.test.ts` › passes the server's own error page on when nothing is saved |
| E082 | A new version cannot fetch every file | The old version stays whole | `__tests__/lib/offline-pages.test.ts` › drops an old page that the new version could not replace |
| E083 | "Save all" is interrupted | It says what failed and does not claim success | `__tests__/lib/offline-pages.test.ts` › fetches what is missing, counts files already |
| E084 | "Save all" ends | A check confirms the real files before saying so | `scripts/e2e-offline-download.mjs` › Download All: progress counts real files |
| E085 | A change is made offline and the app is closed | It waits on the device and is sent later | `__tests__/lib/background-sync.test.ts` › keeps a change without a connection and sends it later |
| E086 | Three edits of one setting offline | Only the newest is sent | `__tests__/lib/background-sync.test.ts` › only the newest edit of the same thing is sent |
| E087 | Two tabs flush the queue at the same moment | Each change is sent once | `__tests__/lib/background-sync.test.ts` › two flushes at once send each entry once |
| E088 | The server says "too many requests" with Retry-After | The queue waits that long | `__tests__/lib/background-sync.test.ts` › waits longer after each server error, honours Retry-After |
| E089 | The server refuses a change for good | It is dropped and the next ones go on | `__tests__/lib/background-sync.test.ts` › drops what the server refuses for good and keeps going |
| E090 | An edit is made while the older one is being sent | It is not lost | `__tests__/lib/background-sync.test.ts` › an edit made while the older one is being sent is not lost |
| E091 | A post is sent twice by the queue | Stored once, mailed once | `__tests__/api/community.test.ts` › a post replayed by the offline queue is accepted once |
| E092 | The connection drops on submit and the page is reloaded | The text is still there | `scripts/e2e-next-stage.mjs` › Connection drops on submit |
| E093 | Slow 3G | A skeleton is shown at once | `scripts/e2e-next-stage.mjs` › Slow 3G shows a skeleton |
| E094 | A request never answers | It is given up after a limit, with Retry | `__tests__/lib/resilience.test.ts` › gives up on a request that never answers |
| E095 | Data could not be loaded | "Could not load" with Retry, never "nothing found" | `__tests__/lib/offline-pwa.test.ts` › shows a retry card when no data could be loaded |
| E096 | A hymn arrives as a partial 206 answer | It is not stored as the whole file | `__tests__/lib/production-fixes.test.ts` › rejects partial (206), empty and missing responses |
| E097 | Two parts of a page ask for the same thing at once | One request | `__tests__/lib/production-fixes.test.ts` › collapses identical concurrent requests into one |

## Storage and the device

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E098 | localStorage is blocked (private mode, strict cookies) | The app runs on memory | `__tests__/lib/resilience.test.ts` › replaces a localStorage that throws with an in-memory one |
| E099 | The stored value is broken JSON | The default is used | `__tests__/lib/use-stored-state.test.ts` › falls back on corrupt JSON |
| E100 | The stored text size is 99 | Brought into range | `__tests__/lib/a11y.test.ts` › clamps any stored (possibly corrupt) scale index into range |
| E101 | A setting is changed in one tab | The other follows | `scripts/e2e-next-stage.mjs` › A setting changed in one tab applies in the other |
| E102 | The page is rendered on the server, where there is no storage | The default is used, without a hydration error | `__tests__/lib/use-stored-state.test.ts` › renders the fallback on the server |
| E103 | Many pictures were made in the icon page | The oldest that are not favourites go first | `__tests__/lib/design-system.test.ts` › drops the oldest pictures that are not favourites |
| E104 | The phone is turned, or the page is enlarged to 200% | Nothing is cut and the place is kept | `scripts/e2e-next-stage.mjs` › Rotation, 200% zoom and swiping slides |
| E105 | A phone 360 px wide | Nothing is wider than the screen | `scripts/e2e-user-stories.mjs` › No horizontal overflow on key pages |
| E106 | Reduced motion is on | No transition, no flying eagle | `scripts/e2e-motion.mjs` › reduced motion: the page changes without a transition |
| E107 | Safari's engine and view transitions | Not called: it crashes the tab there | `__tests__/lib/navigation-history.test.ts` › never asks Safari's engine for a view transition |
| E108 | The page is printed | White paper, no menus or buttons | `scripts/e2e-next-stage.mjs` › Printing: white background, no menus or buttons |
| E109 | The app is opened inside Facebook's browser | A banner explains how to open the real browser | `scripts/e2e-next-stage.mjs` › Facebook's browser |

## Navigation and languages

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E110 | /en/prayers is opened directly | English page, left to right | `scripts/e2e-user-stories.mjs` › English locale renders under /en |
| E111 | The language is changed on a page with parameters | Page and parameters are kept | `scripts/e2e-next-stage.mjs` › Changing the language keeps the page and its parameters |
| E112 | An address that does not exist | 404 with a heading and a way home | `scripts/e2e-user-stories.mjs` › Unknown page: 404 with a heading and a way home |
| E113 | Back on a page that was opened directly | Goes to its parent | `scripts/e2e-motion.mjs` › a page opened directly goes to its parent |
| E114 | Back after an exam | Never goes into the finished exam | `__tests__/lib/navigation-history.test.ts` › returns to the visit of the parent, past finished exams |
| E115 | Back after signing in | Skips the sign-in pages | `__tests__/lib/navigation-history.test.ts` › skips sign-in pages once the visitor is through them |
| E116 | Several days were opened in the calendar page | One Back leaves the page | `__tests__/lib/navigation-history.test.ts` › leaves a page in one step whatever dates or tabs were opened on it |
| E117 | A string is missing in one language | The build's tests fail | `__tests__/lib/i18n.test.ts` › has the same keys in every locale |
| E118 | Arabic text left in the English interface | The tests fail | `__tests__/lib/i18n.test.ts` › has no Arabic in English or Coptic |
| E119 | A Coptic font has not arrived yet | The text is readable and swaps later | `__tests__/lib/coptic-text.test.ts` › the font swaps, and is preloaded where Coptic is the main text |

## Forms and what people type

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E120 | A quiz code typed with spaces, lower case or Arabic digits | Understood | `__tests__/lib/resilience.test.ts` › reads the quiz code in %j |
| E121 | An e-mail address with a space or a capital | Cleaned | `__tests__/lib/resilience.test.ts` › cleans e-mail addresses |
| E122 | Pasted text holds invisible direction marks | Removed; line breaks, emoji and tashkeel stay | `__tests__/lib/resilience.test.ts` › removes invisible characters and odd spaces from pasted text |
| E123 | A picture is an SVG, or is 40 MB | Refused with a clear message | `__tests__/lib/resilience.test.ts` › refuses other file types, SVG included, and oversized files |
| E124 | A review without stars | It says what is missing | `scripts/e2e-community.mjs` › stars are required |
| E125 | An empty community post | It says what is missing | `scripts/e2e-moderation.mjs` › an empty post says what is missing |
| E126 | A review is sent twice | One review; one e-mail | `__tests__/api/reviews.test.ts` › a second review changes the first; the same one again changes and sends nothing |
| E127 | The mail server is down | The review is still stored | `__tests__/api/reviews.test.ts` › a broken mail server does not undo the review |
| E128 | No mail service is configured for reports | The visitor's own mail app opens with the message ready | `__tests__/api/report-issue.test.ts` › asks the visitor's own mail app to send it |
| E129 | A report holds a sign-in code or token in its address | Removed before sending | `__tests__/lib/report-issue.test.ts` › the route keeps the place and drops codes, tokens and the hash |

## Community

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E130 | An insult is disguised with dots, tatweel or repeated letters | Refused with the reason; the text stays in the box | `scripts/e2e-moderation.mjs` › a disguised obscenity comes back with the reason, the text is kept |
| E131 | A holy verse holds a word that is an insult elsewhere | The whole Bible passes the filter | `__tests__/lib/community-moderation.test.ts` › lets the whole Bible through, verse by verse |
| E132 | A post holds a phone number or a link | A person looks at it first | `scripts/e2e-moderation.mjs` › a comment with a phone number waits |
| E133 | Someone writes that they want to die | Stored, answered with people to call, first in the queue | `scripts/e2e-moderation.mjs` › a cry for help is answered with people to call |
| E134 | A cry for help also holds an insult | It still reaches a person | `__tests__/lib/community-moderation.test.ts` › a cry for help always reaches a person |
| E135 | A hostile text of many thousand letters | The filter stays fast | `__tests__/lib/community-moderation.test.ts` › is fast on a long hostile text |
| E136 | A member reports a post twice | Counted once | `__tests__/api/community.test.ts` › reporting twice is harmless |
| E137 | Three different members report a post | It is hidden until the admin decides | `scripts/e2e-moderation.mjs` › three reports hide it |
| E138 | A member asks for another's post to be deleted | Refused | `__tests__/api/community.test.ts` › a member deletes only what is theirs |
| E139 | A member sends "approved" with the post | Ignored: it waits for review | `__tests__/api/community.test.ts` › stores a post for review |
| E140 | The admin tries to stop their own account | Refused | `__tests__/api/community.test.ts` › the admin decides and stops an account, never their own |
| E141 | The migration was not run in the database | The page says so; no database text leaves the server | `__tests__/api/community.test.ts` › a missing migration says so |
| E142 | The author asked not to be named | Others never see the name; the admin does | `scripts/e2e-moderation.mjs` › after the approval others read it, without the name |

## Quizzes and exams

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E143 | A player opens the network panel | The answers are not in the data | `__tests__/api/quiz-security.test.ts` › never includes correctAnswer |
| E144 | The same answer is sent twice | The second is refused, no double points | `__tests__/api/quiz-security.test.ts` › rejects replays with 409 |
| E145 | A player opens the host's page with the join code | Refused | `__tests__/api/quiz-security.test.ts` › refuses a player: the code of an owned quiz is the join code |
| E146 | Someone tries code after code | Stopped after a few | `__tests__/api/quiz-security.test.ts` › rate-limits code guessing |
| E147 | A quiz has no answer key stored | Closed safely; nothing is marked as right | `__tests__/api/quiz-security.test.ts` › fails closed (503) when no answer key exists |
| E148 | A quiz id that is not a UUID | 404, and the database is not asked | `__tests__/api/quiz-security.test.ts` › 404s on a non-UUID quiz id |
| E149 | The connection drops before the verdict | The player may answer again | `__tests__/lib/exam-run.test.ts` › lets the player answer again when the verdict never arrived |
| E150 | The exam is reloaded in the middle | It goes on from the same question | `__tests__/lib/exam-run.test.ts` › is returned for the same exam only |
| E151 | Back and Forward inside an exam | Same question, same choices, same answers | `scripts/e2e-next-stage.mjs` › Back and Forward inside an exam |
| E152 | Results were made on two devices | The larger totals are kept | `__tests__/lib/quiz-results.test.ts` › merges the account's totals by taking the larger ones |
| E153 | A stage is opened before the one below is passed | Locked | `scripts/e2e-user-stories.mjs` › stages beyond progress are locked |
| E154 | A stage has a question twice, or two right options | Impossible: every question is checked | `__tests__/lib/quiz-stages.test.ts` › every question is well-formed |

## AI, voice and sound

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E155 | The first model is out of quota | The next one answers | `__tests__/lib/model-router.test.ts` › fails over 429 |
| E156 | A model hangs before its first word | It is left for the next | `__tests__/api/chat-route.test.ts` › a model that hangs before its first word |
| E157 | The stream breaks in the middle | What arrived stays, with a notice | `__tests__/api/chat-route.test.ts` › a stream that breaks mid-answer ends with a notice |
| E158 | Every model is down | A clear message with Retry | `scripts/e2e-next-stage.mjs` › a full outage ends in a clear message |
| E159 | A message pretends to be a system instruction | It stays a user's message | `__tests__/lib/chat-messages.test.ts` › never forwards a client-supplied system role |
| E160 | A model returns broken JSON for a quiz | The next model is asked | `__tests__/lib/model-router.test.ts` › quiz: 429, then invalid JSON, then a valid quiz |
| E161 | No source was found for a question | The answer says so | `__tests__/api/chat-route.test.ts` › no retrieved passage |
| E162 | The visitor leaves while the answer is written | The work stops | `__tests__/lib/model-router.test.ts` › stops when the client goes away |
| E163 | Every voice service fails | The device's own voice, or a general message | `__tests__/lib/tts.test.ts` › answers 503 with a generic message when every voice fails |
| E164 | Safari asks for a part of the sound | It gets that part | `__tests__/lib/tts.test.ts` › with byte ranges for Safari |
| E165 | A hymn plays and read-aloud starts | The hymn pauses | `scripts/e2e-next-stage.mjs` › One sound at a time |
| E166 | The text has markup or references such as Jn 3:16 | Read as chapter and verse; the markup is silent | `__tests__/lib/tts.test.ts` › reads references and Arabic-Indic digits as chapter and verse |

## Notifications

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E167 | The same push arrives twice | One notification | `scripts/e2e-next-stage.mjs` › one message shows exactly one notification |
| E168 | Two schedulers start the same daily job | One is sent | `__tests__/lib/notifications.test.ts` › sends once when two schedulers call at the same moment |
| E169 | OneSignal fails, then recovers | The retry sends it | `__tests__/lib/notifications.test.ts` › releases the slot when OneSignal fails |
| E170 | A push holds a link to another site | It opens our page only | `__tests__/lib/notifications.test.ts` › only opens pages of this site |
| E171 | Notifications were refused | Clear steps to turn them on | `scripts/e2e-next-stage.mjs` › Notifications denied |
| E172 | iPhone Safari outside the Home Screen | It says to install first | `__tests__/lib/notifications.test.ts` › iPhone Safari in the browser must install first |

## Security

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E173 | An attacker's page posts to our API with the visitor's cookies | Refused | `scripts/e2e-user-stories.mjs` › cross-site mutation refused |
| E174 | ?next=//evil.example after signing in | Home, never the other site | `__tests__/api/routes.test.ts` › ignores hostile next=%s |
| E175 | CRON_SECRET is not set and the header says "Bearer undefined" | Refused | `__tests__/lib/api-guard.test.ts` › FAILS CLOSED when CRON_SECRET is unset |
| E176 | A body of 10 MB | 413 before it is read | `__tests__/lib/api-guard.test.ts` › returns 413 when Content-Length is over the cap |
| E177 | A filter value such as "1,user_id.neq.0" | Refused before the query | `__tests__/lib/api-guard.test.ts` › accepts UUIDs and rejects filter-injection payloads |
| E178 | &lt;scr&lt;script>ipt> inside a comment | No tag is left, whatever the nesting | `__tests__/lib/strip-tags.test.ts` › never lets a '&lt;' through, whatever the nesting |
| E179 | Another member's id in ?userId= | Ignored | `scripts/e2e-user-stories.mjs` › another user's forms cannot be listed by userId |
| E180 | Public reviews are read by a visitor | No e-mail and no user id in the answer | `__tests__/lib/feedback-privacy.test.ts` › anonymous viewers never see e-mail, user id or unknown columns |
| E181 | An exception's text in an answer | The tests fail | `__tests__/api/error-responses.test.ts` › finds the route handlers |
| E182 | Another site puts ours in a frame | Refused | `scripts/e2e-user-stories.mjs` › CSP without vercel.live outside preview, no framing |
| E183 | The Supabase settings are missing in a deployment | Prayers and readings still open; only accounts fail | `__tests__/lib/supabase-unconfigured.test.ts` › the browser client is created without its settings |
| E184 | A sign-in is tried again and again with a wrong password | Each failure waits longer, up to 15 minutes | `__tests__/lib/auth-throttle.test.ts` › allows 2 free failures, then locks |
| E185 | The admin's address is set but not confirmed in the account | Not an admin | `__tests__/api/routes.test.ts` › isAdminUser requires a confirmed e-mail |
| E186 | One address floods a form or an inbox | Stopped per minute and per day | `__tests__/lib/abuse-guards.test.ts` › enforces per-minute then per-day caps |
| E187 | X-Forwarded-For holds junk to escape the limit | It counts as the same visitor | `__tests__/lib/api-guard.test.ts` › ignores junk in x-forwarded-for |
| E188 | A bot fills the hidden field of the questions page | Dropped without telling it | `__tests__/api/forms-saraha.test.ts` › honeypot submissions are dropped silently |
| E189 | JSON inside an inline script holds "&lt;/script>" | It cannot close the script | `__tests__/lib/code-scanning.test.ts` › cannot close the script element or break the statement |
| E190 | The service key is missing on the server | Importing is safe; the first use says what is missing | `__tests__/lib/supabase-admin.test.ts` › imports without env vars and throws a clear error on first use |

## Accounts

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E191 | The new account's address is already taken, and the service hides it | The visitor is told to sign in | `__tests__/lib/auth-flow.test.ts` › finds a taken address that Supabase hides |
| E192 | A provider returns an error with technical text | Our own words are shown | `__tests__/lib/auth-flow.test.ts` › puts only our own word in the address |
| E193 | Google's sign-in is not set up any more | Seen before the visitor leaves the site | `__tests__/lib/auth-flow.test.ts` › a deleted client is seen before the visitor leaves |
| E194 | The same account is used on a new phone | Its settings come with it | `__tests__/lib/design-system.test.ts` › the account wins on a new device |

## Verse flight (the eagle) and small things

| # | Case | What must happen | Checked by |
| --- | --- | --- | --- |
| E195 | The morning push and the first visit both announce the verse | One flight for both | `__tests__/lib/eagle.test.ts` › the morning push and the first visit of the day are one event |
| E196 | The verse arrives during an exam or on the sign-in page | No flight | `__tests__/lib/eagle.test.ts` › does not fly when it is switched off |
| E197 | The finger rests on the flying verse | It stays until the finger leaves | `scripts/e2e-motion.mjs` › it stays while the pointer or finger is on it |
| E198 | The browser asks for /favicon.ico by itself | It is there; nothing in the console | `scripts/e2e-smoke.mjs` › page-loads clean |
| E199 | GitHub refuses the "latest change" request | The box disappears, no error | `__tests__/api/github-latest-commit.test.ts` › degrades to 200 { available: false } |
| E200 | A dialog is open and Tab is pressed again and again | Focus stays inside; Escape closes and returns it | `__tests__/lib/a11y.test.ts` › is a labelled modal dialog that traps Tab |

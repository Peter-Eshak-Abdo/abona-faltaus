# The Bible in three languages

| Text | File | Books | Source and licence |
| --- | --- | --- | --- |
| Arabic (Van Dyck + deuterocanon) | `public/bible-json/bible_fixed.json`, `arabic_deuterocanon.json` | 67 + 9 = 76 | Supabase `bible_verses` |
| English | `public/bible-json/english_bible.json` | 76 | King James Version; deuterocanon from the Douay-Rheims (same numbering as the Arabic); Psalm 151 from the World English Bible. Public domain |
| Coptic | `public/bible-json/coptic_bible.json` | 67 | New Testament, Law, Job, Psalms, Prophets: Bohairic. Other books: Sahidic, CC BY-SA 4.0, CoptOT / Coptic SCRIPTORIUM / KELLIA. Books without a surviving text are missing |

`scripts/build-bible-chunks.mjs` (before every dev and build) splits them into `public/bible-json/chunks/{ar,en,cop}`:
an index and one file per book. The reader downloads the book that is opened; the service worker keeps it.

**Numbers.** The reader pairs the texts by the verse number of the Arabic Bible.

- The English was chosen book by book so that its numbers are the Arabic ones. A test compares every book, chapter and
  verse. One difference is known: the Arabic Baruch 5 has no verses 6-9.
- The Coptic Bible numbers and divides its verses like the Septuagint (its Psalm 22 is the Arabic Psalm 23).
  `data/coptic-alignment.json` says which Arabic verse each Coptic verse stands under. It is made by
  `scripts/bible/align-coptic.mjs`, which learns the vocabulary from the New Testament, where the numbers agree, and
  finds the best order-keeping match in the rest. `last` marks a Coptic verse that holds several Arabic ones.

**Verse of the Day.** `scripts/import-daily-verses.mts` builds the Arabic pool; `scripts/bible/sync-daily-verses.mts`
adds the same verses in English and Coptic and the three references. A verse whose Coptic did not survive whole leaves
the rotation (`retired`, reasons in `data/daily-verses-coptic.json`): no text is ever made up.

**Titles inside chapters.** `public/data/bible-headings/{ar,en}.json`, made by `npm run bible:headings`
(`scripts/bible/import-headings.mjs`; takes a table of your own too). English: Berean Standard Bible, public domain. Arabic: taken from
Biblica® Open New Arabic Version™ (كتاب الحياة) 2012, Copyright © Biblica, Inc., CC BY-SA 4.0; the titles are shown with the Van Dyck text and
stay under the same licence. Lines in `data/bible/headings-<lang>.tsv` are applied last. The titles are an editor's help, not Scripture: they
are never copied with a verse.

**Order.** Favourites and the last place read are positions in the Arabic list: only ever append to it.

Rebuild: `node scripts/bible/import-english.mjs <dir>`, `import-coptic.mjs <dir>`, `import-arabic-deuterocanon.mjs`,
`align-coptic.mjs`, `node scripts/build-bible-chunks.mjs`, `sync-daily-verses.mts`. Each file's header says what it needs.

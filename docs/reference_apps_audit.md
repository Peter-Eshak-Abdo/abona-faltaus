# What the reference apps do, and what this site took from them

Read on 2 January 2027 from the owner's folder «Church Analysis»: an analysis of Orsozoxi, the unpacked packages of Agios Bible and Catechism,
the packages of "Bible Every Day", and `Applications.txt`.

**What was taken is the idea of a feature. No text, sound, picture or code of another app is in this repository.** Orsozoxi keeps its content in 538
encrypted files; they were left closed. Each text here comes from an open licence or from the parish's own files.

## The apps

| App | Built with | What it does well |
| --- | --- | --- |
| Orsozoxi (أرثوذكسي) | Flutter, `just_audio`, `audio_service`; content inside the app | Everything in one place and offline: titles inside chapters, notes, commentary, readings, liturgies, praise, saints, games, radio |
| Agios Bible | Next.js, static export | Quick reading; choosing a range of verses |
| Catechism | Flutter | Book → section → question; round quick buttons |
| Bible Every Day | Android split packages | One task for each day, and a reminder |

## Feature by feature

"New" is what this branch added after the audit.

| Feature | In | Here |
| --- | --- | --- |
| Titles inside a chapter («راحة لشعب الله» before Hebrews 4:1) | Orsozoxi | **New**: Arabic and English titles, can be hidden |
| Reading look: paper, night, spacing, size, width, verses or paragraphs | Orsozoxi | **New** |
| Highlight in colours, choose a range, copy, share | Orsozoxi, Agios | **New** |
| Three languages side by side | Orsozoxi (partly) | Here before, with Coptic |
| Verse on a picture | Orsozoxi | Studio, **new**: 32 Coptic and biblical drawings |
| Agpeya | Orsozoxi | **New**: all hours in Arabic, English and Coptic side by side |
| Hymns with words and sound | Orsozoxi | **New**: four columns, text that follows the cantor, hymns over the slides of the Mass and praise |
| Readings of the day, synaxarium, Mass, praise (annual and Kiahk) | Orsozoxi | Here before, from the parish's decks |
| Questions and answers by subject | Catechism | The assistant answers with sources; a fixed catechism needs a text with permission |
| A task for each day | Bible Every Day | Here before: Bible in a year, verse of the day, notification |
| Groups and competitions | Orsozoxi | Live quizzes; **new**: the owner looks over the answers before the result is announced |
| Notes | Orsozoxi | Lesson notebook; **new**: pictures, films and prompts for a lesson |
| Calls for prayer, community | none | Here before |
| Feedback from every page | none | **New** |

## Not taken, and why

| Feature | Why not now |
| --- | --- |
| Commentary on each verse and on the readings | The texts belong to their authors. Needs written permission. |
| Places of the Bible on a map | A large dataset of its own. Good second step after the roadmap. |
| Word search, puzzle, matching, ordering | The quiz covers the same hour of the class. Small to add later. |
| Radio and live channels | Streams belong to the channels; links are in the servants' library. |
| Madayeh and doxologies of each saint | Waits for the hymns encyclopedia (`docs/ROADMAP_LONG_TERM.md`). |

## The titles inside chapters

| Language | Source | Licence |
| --- | --- | --- |
| Arabic | Biblica® Open New Arabic Version™ 2012 (كتاب الحياة) | CC BY-SA 4.0 |
| English | Berean Standard Bible | Public domain |

They are `public/data/bible-headings/{ar,en}.json`. One command makes them again, and the same command takes titles of your own:

```bash
npm run bible:headings                        # both languages, from the open sources
npm run bible:headings -- ar titles.tsv       # from a table: HEB <tab> 4 <tab> 1 <tab> راحة لشعب الله
```

A line in `data/bible/headings-ar.tsv` is applied last, so the site's own wording wins.

# Daily readings (Katameros)

| Part | File |
| --- | --- |
| Table of references (which passage on which day) | `public/data/katameros.json`, built by `scripts/katameros/build-lectionary.mjs` |
| Rules (which row a civil date uses) | `lib/katameros/lectionary.ts` |
| References → verses in Arabic, English, Coptic | `lib/katameros/text.ts` |
| Server / device loaders | `lib/katameros/server.ts`, `lib/katameros/client.ts` |
| API and page | `app/api/readings/route.ts`, `app/[locale]/readings/page.tsx` |
| Tests | `__tests__/lib/katameros.test.ts` |

## Table format

`annual["month-day"]`, `sunday["month-nth"]`, `lent["week-weekday"]`, `pentecost["week-weekday"]` (weekday 0 = Sunday),
`feast[name]`, `pascha[day]` (list of hours). A row: `v` Vespers [psalm, gospel], `m` Matins [psalm, gospel],
`l` Liturgy [pauline, catholic, acts, psalm, gospel], `p` prophecies of Matins, `vp` prophecy of Vespers, `l2` second psalm.

Reference: `book.chapter:verses`. `3-end` to the end of the chapter, `5,7` separate verses in that order, `4:16-5:9` over
a chapter, `+` continues the same reading, `|` begins another reading. Books 1–66 in the usual order, then 67 Baruch,
68 Tobit, 69 Judith, 70–71 1–2 Maccabees, 72 Wisdom, 73 Sirach. **Psalms carry the numbers of our Arabic Bible (Hebrew
numbering)**; printed Katameros books and suscopts.org use the Septuagint's, one lower for most psalms.

## Sources

- References: [pierresaid/katameros-api](https://github.com/pierresaid/katameros-api) (MIT). Checked against the Coptish
  datastore (762 days), St-Takla.org (80 days) and suscopts.org (16 days).
- Holy Week services missing there (Palm Sunday 9th and 11th hours, the eve of Monday, the basin and Liturgy of Covenant
  Thursday): the parish's Holy Week slides in `public/liturgy-data`.
- Text: the site's own Bibles, never copied from the sources.

## Rules, in order of precedence

1. Lazarus Saturday to Easter, the Sunday of Thomas, Ascension, Pentecost.
2. Nativity and Theophany with their Paramoun (one day; two or three when the feast is a Sunday or a Monday), Nayrouz, the
   Cross (17–19 Tout, 10 Baramhat), Circumcision, Cana, Presentation, Annunciation, Entry into Egypt, Transfiguration —
   also on a Sunday and inside a season.
3. Nineveh, Great Fast, Fifty Days: by distance from Easter.
4. The four Sundays before the Nativity are the Sundays of Kiahk; the first may fall at the end of Hator.
5. The 29th on a Sunday, except in Toba and Amshir: the readings of 29 Baramhat.
6. Other Sundays by their number in the Coptic month; other days by the Coptic day.

## For a priest to confirm

The sources disagree on these days. The site follows the first reading named.

| Day | Site (Liturgy Gospel) | Other |
| --- | --- | --- |
| 2nd Sunday of Toba on 12 Toba (21 Jan 2024) | Luke 11:27-36 — suscopts.org | John 1:35-51 — St-Takla, datastore |
| 11 Hator | Luke 1:1-25 — suscopts.org | Luke 21:12-19 — St-Takla, datastore |
| 19 Mesra | Matthew 4:23–5:16 — suscopts.org | Mark 10:35-45 — St-Takla, datastore |
| Matins psalm, Thursday of the 7th week of the Great Fast | Psalm 63:1 | also Psalm 64:2-4 in a second row of the database |

At the basin of Covenant Thursday the Church also reads abridged passages of Exodus 14–15 and Joshua 1 and 3; the page
does not show them, the slides under `/liturgies` do.

# Using the Abouna Faltaous Bible dataset from Supabase

The Arabic Bible used by this site (Orthodox canon, **76 books, 35,797 verses**, each verse available
**with tashkeel** and **without**) lives in a single Postgres table, `public.bible_verses`, on Supabase.
This guide shows how to read it safely from JavaScript/TypeScript, plain REST/`cURL` and Python, and how
to host your own copy.

> **TL;DR** — the table is **read-only for the public**. Anyone holding the project's *anon* key can
> `SELECT`; nobody can `INSERT`/`UPDATE`/`DELETE` (enforced by Row Level Security **and** revoked
> privileges, see [Security model](#security-model)).

Replace `YOUR_PROJECT_REF` and `YOUR_ANON_KEY` below with the values published by the maintainers of the
instance you use (or with your own project after [self-hosting](#host-your-own-copy)). The anon key is
*meant* to be public; **never** use or share a `service_role` key.

---

## 1. Schema

Verified against the real export (`bible_verses_rows.csv`, 35,797 rows).

### `public.bible_verses`

| Column | Type | Description |
|---|---|---|
| `id` | integer / bigint, **PK** | Global reading order, `1 … 35797`. Order by this to get the Bible in canonical order. |
| `book_name` | text | Stable book key such as `01-Genesis`, `47-Matthew` (see [book list](#book-keys)). The numeric prefix is the book order. |
| `chapter_number` | integer | 1-based chapter. |
| `verse_number` | integer | 1-based verse. |
| `vocalized_text` | text | Arabic **with** tashkeel (diacritics). Use for display. |
| `plain_text` | text | Arabic **without** tashkeel. Use for search/matching. |
| `fts_vector` | tsvector | Pre-computed full-text vector (stemmed Arabic tokens). Optional; `plain_text` + `search_bible_verses` is simpler. |

There are no foreign keys: books and chapters are *derived* by grouping on `book_name` / `chapter_number`.

Example row:

```json
{
  "id": 1,
  "book_name": "01-Genesis",
  "chapter_number": 1,
  "verse_number": 1,
  "vocalized_text": "فِي الْبَدْءِ خَلَقَ اللهُ السَّمَاوَاتِ وَالأَرْضَ.",
  "plain_text": "في البدء خلق الله السماوات والارض."
}
```

### RPC: `public.search_bible_verses(search_query text, match_limit int default 30, match_offset int default 0)`

Diacritic-, hamza-, `ى/ي`- and `ة/ه`-insensitive substring search over `plain_text`. LIKE wildcards in the
input are escaped, `match_limit` is clamped to 1–100. Returns
`id, book_name, chapter_number, verse_number, vocalized_text, plain_text`. Installed by
`supabase/migrations/20261206000000_bible_verses_read_only_and_search.sql`.

### Book keys

| # | `book_name` | App abbrev | Arabic name | Chapters | Verses |
|---|---|---|---|---:|---:|
| 1 | `01-Genesis` | `gn` | التكوين | 50 | 1533 |
| 2 | `02-Exodus` | `ex` | الخروج | 40 | 1213 |
| 3 | `03-Leviticus` | `lv` | اللاويين | 27 | 859 |
| 4 | `04-Numbers` | `nm` | العدد | 36 | 1288 |
| 5 | `05-Deuteronomy` | `dt` | التثنية | 34 | 959 |
| 6 | `06-Joshua` | `js` | يشوع | 24 | 658 |
| 7 | `07-Judges` | `jd` | القضاة | 21 | 618 |
| 8 | `08-Ruth` | `rt` | راعوث | 4 | 85 |
| 9 | `09-1-Samuel` | `1sm` | صموئيل الأول | 31 | 810 |
| 10 | `10-2-Samuel` | `2sm` | صموئيل الثاني | 24 | 695 |
| 11 | `11-1-Kings` | `1ki` | الملوك الأول | 22 | 816 |
| 12 | `12-2-Kings` | `2ki` | الملوك الثاني | 25 | 719 |
| 13 | `13-1-Chronicles` | `1ch` | أخبار الأيام الأول | 29 | 942 |
| 14 | `14-2-Chronicles` | `2ch` | أخبار الأيام الثاني | 36 | 822 |
| 15 | `15-Ezra` | `ezr` | عزرا | 10 | 280 |
| 16 | `16-Nehmiah` | `ne` | نحميا | 13 | 407 |
| 17 | `17-tobit__deu` | `to` | طوبيا | 14 | 297 |
| 18 | `18-judith__deu` | `jdt` | يهوديت | 16 | 346 |
| 19 | `19-1-Esther` | `es` | أستير | 10 | 167 |
| 20 | `19-2-esther-the-rest__deu` | `2es` | تتمه استير | 7 | 108 |
| 21 | `20-Job` | `job` | أيوب | 42 | 1070 |
| 22 | `21-1-Psalms` | `ps` | المزامير | 150 | 2459 |
| 23 | `21-2-Psalm-151__Deu` | `2ps` | مزمور151 | 1 | 8 |
| 24 | `22-Proverbs` | `pr` | الأمثال | 31 | 915 |
| 25 | `23-Ecclesiastes` | `ec` | الجامعة | 12 | 222 |
| 26 | `24-Song-of-Songs` | `so` | نشيد الأنشاد | 8 | 117 |
| 27 | `25-wisdom__deu` | `wi` | الحكمة | 19 | 439 |
| 28 | `26-sirach__deu` | `sir` | يشوع بن سيراخ | 51 | 1590 |
| 29 | `27-Isiah` | `is` | إشعياء | 66 | 1292 |
| 30 | `28-Jeremiah` | `jr` | إرميا | 52 | 1364 |
| 31 | `29-Lamentations` | `la` | مراثي إرميا | 5 | 154 |
| 32 | `31-Ezekiel` | `ez` | حزقيال | 48 | 1273 |
| 33 | `30-baruch__deu` | `bar` | باروخ | 6 | 210 |
| 34 | `32-1-Daniel` | `dn` | دانيال | 12 | 357 |
| 35 | `32-2-daniel-the-rest__deu` | `2dn` | تتمة دانيال | 3 | 207 |
| 36 | `33-Hosea` | `ho` | هوشع | 14 | 197 |
| 37 | `34-Joel` | `jl` | يوئيل | 3 | 73 |
| 38 | `35-Amos` | `am` | عاموس | 9 | 146 |
| 39 | `36-Obadiah` | `ob` | عوبديا | 1 | 21 |
| 40 | `37-Jonah` | `jon` | يونان | 4 | 48 |
| 41 | `38-Micah` | `mic` | ميخا | 7 | 105 |
| 42 | `39-Nahum` | `na` | ناحوم | 3 | 47 |
| 43 | `40-Habakuk` | `hab` | حبقوق | 3 | 56 |
| 44 | `41-Zephaniah` | `zep` | صفنيا | 3 | 53 |
| 45 | `42-Haggai` | `hg` | حجي | 2 | 38 |
| 46 | `43-Zechariah` | `zec` | زكريا | 14 | 211 |
| 47 | `44-Malachi` | `mal` | ملاخي | 4 | 55 |
| 48 | `45-first-maccabees__deu` | `1mac` | المكابيين الاول | 16 | 929 |
| 49 | `46-second-maccabees__deu` | `2mac` | المكابين الثاني | 15 | 558 |
| 50 | `47-Matthew` | `mt` | انجيل متى | 28 | 1073 |
| 51 | `48-Mark` | `mk` | انجيل مرقس | 16 | 678 |
| 52 | `49-Luke` | `lk` | انجيل لوقا | 24 | 1151 |
| 53 | `50-John` | `jn` | انجيل يوحنا | 21 | 879 |
| 54 | `51-Acts` | `ac` | أعمال الرسل | 28 | 1007 |
| 55 | `52-Romans` | `ro` | رسالة رومية | 16 | 433 |
| 56 | `53-1-Corinthians` | `1co` | رسالة كورنثوس الأولى | 16 | 437 |
| 57 | `54-2-Corinthians` | `2co` | رسالة كورنثوس الثانية | 13 | 257 |
| 58 | `55-Galatians` | `ga` | رسالة غلاطية | 6 | 149 |
| 59 | `56-Ephesians` | `ep` | رسالة أفسس | 6 | 155 |
| 60 | `57-Philipians` | `php` | رسالة فيلبي | 4 | 104 |
| 61 | `58-Colossians` | `col` | رسالة كولوسي | 4 | 95 |
| 62 | `59-1-thessalonians` | `1th` | رسالة تسالونيكي الأولى | 5 | 89 |
| 63 | `60-2-thessalonians` | `2th` | رسالة تسالونيكي الثانية | 3 | 47 |
| 64 | `61-1-Timothy` | `1ti` | رسالة تيموثاوس الأولى | 6 | 114 |
| 65 | `62-2-Timothy` | `2ti` | رسالة تيموثاوس الثانية | 4 | 83 |
| 66 | `63-Titus` | `ti` | رسالة تيطس | 3 | 46 |
| 67 | `64-Phillemon` | `phm` | رسالة فليمون | 1 | 25 |
| 68 | `65-Hebrews` | `hb` | رسالة عبرانيين | 13 | 303 |
| 69 | `66-James` | `ja` | رسالة يعقوب | 5 | 108 |
| 70 | `67-1-Peter` | `1pe` | رسالة بطرس الأولى | 5 | 105 |
| 71 | `68-2-Peter` | `2pe` | رسالة بطرس الثانية | 3 | 61 |
| 72 | `69-1-John` | `1jn` | رسالة يوحنا الأولى | 5 | 105 |
| 73 | `70-2-John` | `2jn` | رسالة يوحنا الثانية | 1 | 13 |
| 74 | `71-3-John` | `3jn` | رسالة يوحنا الثالثة | 1 | 15 |
| 75 | `72-Jude` | `jude` | رسالة يهوذا | 1 | 25 |
| 76 | `73-Revelation` | `re` | رؤيا يوحنا | 22 | 404 |

Books marked with `__deu` in their key (Tobit, Judith, Wisdom, Sirach, Baruch, Maccabees, rests of
Esther/Daniel, Psalm 151) are the deuterocanonical books of the Orthodox canon.

### Known data quirks (please read)

* **Matthew 12:3 and 12:4 are duplicated** (ids `28184`/`28230` and `28185`/`28231`). De-duplicate on
  `(book_name, chapter_number, verse_number)` if you need strict uniqueness.
* **Wisdom 13:19 (id `18708`) is empty** in the source text.
* `plain_text` is *mostly* normalised but not perfectly (some `أ/إ` survive, `ة`/`ى` are kept). Always run
  your query through the normaliser in [§5](#arabic-search-tips) or use `search_bible_verses`.

---

## 2. JavaScript / TypeScript (`@supabase/supabase-js`)

```bash
npm i @supabase/supabase-js
```

```ts
import { createClient } from "@supabase/supabase-js";

const supabase = createClient("https://YOUR_PROJECT_REF.supabase.co", "YOUR_ANON_KEY", {
  auth: { persistSession: false }, // read-only consumer, no login needed
});

export type Verse = {
  id: number;
  book_name: string;
  chapter_number: number;
  verse_number: number;
  vocalized_text: string;
  plain_text: string;
};

// 2a. A whole chapter (Genesis 1)
export async function getChapter(book: string, chapter: number): Promise<Verse[]> {
  const { data, error } = await supabase
    .from("bible_verses")
    .select("id, book_name, chapter_number, verse_number, vocalized_text, plain_text")
    .eq("book_name", book)
    .eq("chapter_number", chapter)
    .order("verse_number", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

// 2b. A verse range (John 3:16-18)
export async function getVerseRange(book: string, chapter: number, from: number, to: number) {
  const { data, error } = await supabase
    .from("bible_verses")
    .select("verse_number, vocalized_text")
    .eq("book_name", book)
    .eq("chapter_number", chapter)
    .gte("verse_number", from)
    .lte("verse_number", to)
    .order("verse_number");
  if (error) throw error;
  return data ?? [];
}

// 2c. List of books (distinct book_name). Cheap: derive it from a head-less select once and cache it.
export async function getBooks() {
  const { data, error } = await supabase
    .from("bible_verses")
    .select("book_name")
    .eq("chapter_number", 1)
    .eq("verse_number", 1)
    .order("id");
  if (error) throw error;
  return (data ?? []).map((r) => r.book_name);
}

// 2d. Number of chapters in a book
export async function getChapterCount(book: string) {
  const { data, error } = await supabase
    .from("bible_verses")
    .select("chapter_number")
    .eq("book_name", book)
    .order("chapter_number", { ascending: false })
    .limit(1)
    .single();
  if (error) throw error;
  return data.chapter_number;
}

// 2e. Arabic search with pagination (uses the RPC; tashkeel/hamza-insensitive)
export async function searchBible(query: string, page = 0, pageSize = 30) {
  const { data, error } = await supabase.rpc("search_bible_verses", {
    search_query: query,
    match_limit: pageSize,
    match_offset: page * pageSize,
  });
  if (error) throw error;
  return data as Verse[];
}

// 2f. Fetch the ENTIRE Bible (35,797 rows) — PostgREST returns ≤1000 rows per request, so page it.
export async function downloadAll(onProgress?: (n: number) => void) {
  const PAGE = 1000;
  const all: Verse[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("bible_verses")
      .select("id, book_name, chapter_number, verse_number, vocalized_text, plain_text")
      .order("id") // stable order is REQUIRED for correct paging
      .range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...(data ?? []));
    onProgress?.(all.length);
    if (!data || data.length < PAGE) break;
  }
  return all;
}
```

---

## 3. REST API / cURL

Every Supabase project exposes the table at `https://YOUR_PROJECT_REF.supabase.co/rest/v1/bible_verses`
(PostgREST). Send the anon key in **both** headers.

```bash
BASE="https://YOUR_PROJECT_REF.supabase.co/rest/v1"
KEY="YOUR_ANON_KEY"

# One verse: John 3:16
curl -s "$BASE/bible_verses?select=vocalized_text&book_name=eq.50-John&chapter_number=eq.3&verse_number=eq.16" \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY"

# A chapter, in order
curl -s "$BASE/bible_verses?select=verse_number,vocalized_text&book_name=eq.01-Genesis&chapter_number=eq.1&order=verse_number.asc" \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY"

# Pagination (rows 0-29) + total count in the Content-Range response header
curl -si "$BASE/bible_verses?select=id,book_name,chapter_number,verse_number&order=id.asc" \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
  -H "Range-Unit: items" -H "Range: 0-29" -H "Prefer: count=exact"

# Arabic search through the RPC (POST, JSON body). `--data-binary` keeps UTF-8 intact.
curl -s "$BASE/rpc/search_bible_verses" \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  --data-binary '{"search_query":"محبة","match_limit":10,"match_offset":0}'
```

> Filtering with PostgREST operators (`eq`, `gte`, `lte`, `ilike`, …) works too, but prefer the RPC for
> text search: with a raw `ilike` you must escape `%`/`_` yourself and diacritics will not match.

---

## 4. Python

```bash
pip install requests
```

```python
import requests

BASE = "https://YOUR_PROJECT_REF.supabase.co/rest/v1"
KEY = "YOUR_ANON_KEY"
HEADERS = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}

def get_chapter(book: str, chapter: int):
    r = requests.get(
        f"{BASE}/bible_verses",
        headers=HEADERS,
        params={
            "select": "verse_number,vocalized_text",
            "book_name": f"eq.{book}",
            "chapter_number": f"eq.{chapter}",
            "order": "verse_number.asc",
        },
        timeout=15,
    )
    r.raise_for_status()
    return r.json()

def search(query: str, limit: int = 30, offset: int = 0):
    r = requests.post(
        f"{BASE}/rpc/search_bible_verses",
        headers={**HEADERS, "Content-Type": "application/json"},
        json={"search_query": query, "match_limit": limit, "match_offset": offset},
        timeout=15,
    )
    r.raise_for_status()
    return r.json()

def download_all():
    """Whole Bible, 1000 rows at a time (PostgREST default max)."""
    rows, start = [], 0
    while True:
        r = requests.get(
            f"{BASE}/bible_verses",
            headers={**HEADERS, "Range-Unit": "items", "Range": f"{start}-{start + 999}"},
            params={"select": "id,book_name,chapter_number,verse_number,vocalized_text,plain_text", "order": "id.asc"},
            timeout=30,
        )
        r.raise_for_status()
        batch = r.json()
        rows.extend(batch)
        if len(batch) < 1000:
            return rows
        start += 1000

if __name__ == "__main__":
    for v in get_chapter("01-Genesis", 1)[:3]:
        print(v["verse_number"], v["vocalized_text"])
    print(len(search("الله", limit=5)), "results")
```

---

## 5. Arabic search tips

Users type with and without tashkeel, and with many hamza/ya/ta-marbuta variants. Normalise **both** sides:

| Rule | Example |
|---|---|
| strip tashkeel `U+064B–U+0652`, superscript alef `U+0670`, tatweel `U+0640` | `اللهُ` → `الله` |
| `أ إ آ ٱ` → `ا` | `أرض` → `ارض` |
| `ى` → `ي` | `طوبى` → `طوبي` |
| `ة` → `ه` | `كنيسة` → `كنيسه` |
| Arabic-Indic / Persian digits → ASCII | `٣:١٦` → `3:16` |

Reference implementations (identical rules): TypeScript `lib/arabic-search.ts`
(`normalizeArabicSearch`) and SQL `public.bible_normalize()`.

Other edge cases handled by the server-side RPC: queries shorter than 2 characters return nothing,
`%`/`_`/`\` are matched literally, and `match_limit` is capped at 100.

---

## 6. Usage guidelines & pagination best practices

* **Always paginate.** PostgREST returns at most 1000 rows per request. Use `.range()` (JS), the `Range`
  header (REST) or `match_limit/match_offset` (RPC), and **always `order=id`** so pages are stable.
* **Cache aggressively.** Scripture does not change. Download once, store in IndexedDB/SQLite and refresh
  rarely. Please don't hit the API on every keystroke: debounce search by ≥300 ms.
* **Select only the columns you need** (`vocalized_text` *or* `plain_text`, not both, not `fts_vector`).
* **Don't scrape in a tight loop.** Bulk consumers should use `downloadAll()` once, or
  [host their own copy](#host-your-own-copy). Supabase free tiers are rate/bandwidth limited and the
  maintainers may block abusive keys.
* Handle `429`/`5xx` with exponential backoff; handle empty results (`[]`) and `null` `data`.
* Treat `book_name` as an opaque key — do not parse human names out of it.

## Security model

| Layer | What it guarantees |
|---|---|
| **RLS enabled** on `public.bible_verses` | Rows are only visible through an explicit policy. |
| **One policy**: `FOR SELECT TO anon, authenticated USING (true)` | Public read. There is deliberately *no* INSERT/UPDATE/DELETE policy. |
| **`REVOKE INSERT, UPDATE, DELETE, TRUNCATE`** from `anon`, `authenticated` | Defence in depth: even a future wrong policy cannot enable writes. |
| RPC is `SECURITY INVOKER`, `STABLE`, args are clamped | The search function cannot escalate privileges or return unbounded sets. |
| Anon key vs service key | The anon key is public by design. The `service_role` key bypasses RLS and must **never** appear in client code, git or this guide. |

Verify on your instance (SQL editor):

```sql
select relrowsecurity from pg_class where oid = 'public.bible_verses'::regclass;            -- true
select policyname, cmd, roles from pg_policies where tablename = 'bible_verses';             -- 1 row: SELECT
set role anon;  insert into public.bible_verses(book_name) values ('x');  reset role;        -- ERROR: permission denied
```

Or from the outside (must be rejected with `401/403`, never `201`):

```bash
curl -si -X POST "$BASE/bible_verses" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" -d '{"book_name":"x"}' | head -1
```

## Host your own copy

1. Create a Supabase project.
2. In the SQL editor create the table:

   ```sql
   create table if not exists public.bible_verses (
     id             bigint primary key,
     book_name      text    not null,
     chapter_number integer not null,
     verse_number   integer not null,
     vocalized_text text,
     plain_text     text,
     fts_vector     tsvector
   );
   ```
3. Import the CSV (**Table Editor → Import data from CSV**, or `\copy` with `psql`). Columns:
   `id,book_name,chapter_number,verse_number,vocalized_text,plain_text,fts_vector`.
4. Apply `supabase/migrations/20261206000000_bible_verses_read_only_and_search.sql`
   (SQL editor → paste → Run, or `supabase db push`). It is idempotent.
5. Point your app at the new URL + anon key.

## Licensing & attribution

* **Code** in this repository: MIT (see `LICENSE`).
* **Scripture text**: the Arabic text is a church-published translation. Its copyright status is **not
  stated in this repository** — if you redistribute it commercially, confirm permission with the
  publisher/translator of your source edition first. For non-commercial, liturgical and educational use
  attribution is appreciated:

  > Bible text via the *Abouna Faltaous* project — https://github.com/peter-eshak-abdo/abona-faltaus

* Do not present the dataset as an official church publication.

import {
  bookNames,
  oldTestament,
  newTestament,
  shortBookNames,
} from "@/lib/books";
import { DB_NAME_TO_ABBREV } from "@/lib/bible-books-ar";
import { supabase } from "@/lib/supabase";
import { transliterateCopticToArabized } from "@/lib/coptic-transliterate";

// const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
// const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
// const supabase = createClient(supabaseUrl, supabaseKey);

export type VerseObj = {
  verse: number;
  text_vocalized: string;
  text_plain: string;
  text_coptic_arabic?: string;
  /** This verse also holds the following ones, up to this number (the Coptic Bible divides some verses differently). */
  last?: number;
  /** English psalms: the heading that stands before verse 1. */
  title?: string;
};

export type BookObj = {
  abbrev: string;
  name: string;
  chapters: VerseObj[][];
};

// small util to remove Arabic diacritics for matching
function removeArabicDiacritics(str = "") {
  return str
    .toString()
    .normalize("NFKD")
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

// build reverse maps from lib/books
const BOOKNAME_TO_ABBREV: Record<string, string> = {};
for (const k of Object.keys(bookNames)) {
  BOOKNAME_TO_ABBREV[
    removeArabicDiacritics(bookNames[k as keyof typeof bookNames])
  ] = k;
  BOOKNAME_TO_ABBREV[
    removeArabicDiacritics(
      shortBookNames[k as keyof typeof shortBookNames] || "",
    )
  ] = k;
}

// extra manual map (some variants)
const EXTRA_NAME_MAP: Record<string, string> = {
  التكوين: "gn",
  "سفر التكوين": "gn",
  التكوين_: "gn",
  تك: "gn",
  الخروج: "ex",
  اللاويين: "lv",
  العدد: "nm",
  التثنية: "dt",
  يشوع: "js",
  قضاة: "jd",
  راعوث: "rt",
  "صموئيل الأول": "1sm",
  "صموئيل الثاني": "2sm",
  "الملوك الأول": "1ki",
  "الملوك الثاني": "2ki",
  "أخبار الأيام الأول": "1ch",
  "أخبار الأيام الثاني": "2ch",
  عزرا: "ezr",
  نحميا: "ne",
  استير: "es",
  أيوب: "job",
  المزامير: "ps",
  مزمور151: "2ps",
  الأمثال: "pr",
  الجامعة: "ec",
  "نشيد الأنشاد": "so",
  إشعياء: "is",
  إرمية: "jr",
  "مراثي إرمية": "la",
  حزقيال: "ez",
  دانيال: "dn",
  هوشع: "ho",
  يوئيل: "jl",
  عاموس: "am",
  عوبديا: "ob",
  يونان: "jon",
  ميخا: "mic",
  ناحوم: "na",
  حبقوق: "hab",
  صفنيا: "zep",
  حجاي: "hg",
  زكريا: "zec",
  ملاخي: "mal",
  متى: "mt",
  مرقس: "mk",
  لوقا: "lk",
  يوحنا: "jn",
  "أعمال الرسل": "ac",
  رومية: "ro",
  "كورنثوس الأولى": "1co",
  "كورنثوس الثانية": "2co",
  غلاطية: "ga",
  أفسس: "ep",
  فيلبي: "php",
  كولوسي: "col",
  "تسالونيكي الأولى": "1th",
  "تسالونيكي الثانية": "2th",
  "تيموثاوس الأولى": "1ti",
  "تيموثاوس الثانية": "2ti",
  تيطس: "ti",
  فيليمون: "phm",
  عبرانيين: "hb",
  يعقوب: "ja",
  "بطرس الأولى": "1pe",
  "بطرس الثانية": "2pe",
  "يوحنا الأولى": "1jn",
  "يوحنا الثانية": "2jn",
  "يوحنا الثالثة": "3jn",
  يهوذا: "jude",
  "رؤيا يوحنا": "re",
};

function lookupAbbrevByName(name?: string) {
  if (!name) return null;
  const key = removeArabicDiacritics(name);
  if (BOOKNAME_TO_ABBREV[key]) return BOOKNAME_TO_ABBREV[key];
  if (EXTRA_NAME_MAP[name]) return EXTRA_NAME_MAP[name];
  // try partial match (startsWith)
  for (const kk of Object.keys(BOOKNAME_TO_ABBREV)) {
    if (key.includes(kk) || kk.includes(key)) return BOOKNAME_TO_ABBREV[kk];
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Chunked loading (scripts/build-bible-chunks.mjs): index.json (~1 KB gz) + one file per book.
// The reader renders a "skeleton" (every book with the right number of EMPTY chapters, so all
// navigation works) and fills in only the books that are actually opened.
// ---------------------------------------------------------------------------------------------
export type BibleLang = "ar" | "en" | "cop";

/** Raw Coptic chunk: chapter number -> verse number (of the Arabic Bible) -> text. */
type CopticChapterMap = Record<string, Record<string, { coptic?: string; last?: number }>>;

/** Raw English chunk: verse n of a chapter is at n - 1; psalm headings by chapter number. */
type EnglishChunk = { abbrev: string; titles?: Record<string, string>; chapters: string[][] };

/** bible_verses row (Supabase fallback). */
type BibleVerseRow = {
  id: number;
  book_name: string;
  chapter_number: number;
  verse_number: number;
  vocalized_text: string | null;
  plain_text: string | null;
};

let cachedBible: BookObj[] | null = null;

type ChunkIndexEntry = { abbrev?: string; key?: string; file: number; chapters: number; v: string };
type ResolvedEntry = ChunkIndexEntry & { abbrev: string; name: string };

const CANONICAL_ORDER = [...oldTestament, ...newTestament];
const canonicalRank = (abbrev: string) => {
  const i = CANONICAL_ORDER.indexOf(abbrev);
  return i === -1 ? 999 : i;
};

const chunkIndexCache: Partial<Record<BibleLang, Promise<{ version: string; entries: ResolvedEntry[] }>>> = {};
const chunkBookCache = new Map<string, Promise<BookObj>>();

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

function resolveEntry(lang: BibleLang, e: ChunkIndexEntry): ResolvedEntry {
  if (lang !== "cop") {
    const abbrev = e.abbrev || "";
    return { ...e, abbrev, name: bookNames[abbrev as keyof typeof bookNames] || abbrev };
  }
  const key = e.key || "";
  const mapping = COPTIC_BOOK_NAMES[key] || { coptic: key, arabic: key, abbrev: key.toLowerCase() };
  return { ...e, abbrev: mapping.abbrev, name: `${mapping.coptic} (${mapping.arabic})` };
}

function getChunkIndex(lang: BibleLang) {
  if (!chunkIndexCache[lang]) {
    chunkIndexCache[lang] = fetchJson<{ version: string; books: ChunkIndexEntry[] }>(
      `/bible-json/chunks/${lang}/index.json`,
    )
      .then(({ version, books }) => ({
        version,
        // Arabic keeps the source file's order: book indices (favorites, last-read, bookmarks) are
        // positions in this list, and 2 Maccabees / Revelation were appended at the end so that
        // correcting the labels of the source never shifted a stored index.
        entries:
          lang !== "cop"
            ? books.map((b) => resolveEntry(lang, b))
            : books.map((b) => resolveEntry(lang, b)).sort((a, b) => canonicalRank(a.abbrev) - canonicalRank(b.abbrev)),
      }))
      .catch((err) => {
        delete chunkIndexCache[lang]; // allow a retry after a network error
        throw err;
      });
  }
  return chunkIndexCache[lang]!;
}

/** Version of the chunked data (changes whenever any book changes): use it in offline cache keys. */
export async function getBibleVersion(lang: BibleLang): Promise<string> {
  return (await getChunkIndex(lang)).version;
}

/** Every book in canonical order with the right number of (empty) chapters. Tiny download. */
export async function loadBibleSkeleton(lang: BibleLang): Promise<BookObj[]> {
  const { entries } = await getChunkIndex(lang);
  return entries.map((e) => ({
    abbrev: e.abbrev,
    name: e.name,
    chapters: Array.from({ length: e.chapters }, () => [] as VerseObj[]),
  }));
}

/** True once a book's verses are present (skeleton books have only empty chapters). */
export function isBookLoaded(book: BookObj | undefined): boolean {
  return !!book && book.chapters.some((c) => c.length > 0);
}

/** Loads one book (memoised per session; the service worker caches the file for offline use). */
export function loadBibleBook(lang: BibleLang, abbrev: string): Promise<BookObj> {
  const cacheKey = `${lang}:${abbrev}`;
  const hit = chunkBookCache.get(cacheKey);
  if (hit) return hit;

  const p = (async () => {
    const { entries } = await getChunkIndex(lang);
    const entry = entries.find((e) => e.abbrev === abbrev);
    if (!entry) throw new Error(`Unknown book ${lang}/${abbrev}`);
    const url = `/bible-json/chunks/${lang}/${entry.file}.json?v=${entry.v}`;
    if (lang === "ar") {
      const chunk = await fetchJson<{ abbrev: string; chapters: VerseObj[][] }>(url);
      return { abbrev: entry.abbrev, name: entry.name, chapters: chunk.chapters || [] };
    }
    if (lang === "en") return processEnglishBook(entry, await fetchJson<EnglishChunk>(url));
    const chunk = await fetchJson<{ key: string; chMap: CopticChapterMap }>(url);
    return processCopticBook(chunk.key, chunk.chMap);
  })();

  chunkBookCache.set(cacheKey, p);
  p.catch(() => chunkBookCache.delete(cacheKey)); // allow a retry after a network error
  return p;
}

/** Whole Bible from chunks (parallel, cached). Only needed for full-text search. */
async function loadAllBooks(lang: BibleLang, onProgress?: (percent: number) => void): Promise<BookObj[]> {
  const { entries } = await getChunkIndex(lang);
  let done = 0;
  const books = await Promise.all(
    entries.map((e) =>
      loadBibleBook(lang, e.abbrev).then((b) => {
        done++;
        if (onProgress) onProgress(Math.min(99, Math.round((done / entries.length) * 100)));
        return b;
      }),
    ),
  );
  if (onProgress) onProgress(100);
  return books;
}

export async function loadBible(onProgress?: (percent: number) => void): Promise<BookObj[]> {
  if (cachedBible) return cachedBible;

  // 1. Per-book chunks (same origin, cached by the service worker for offline use)
  try {
    const books = await loadAllBooks("ar", onProgress);
    if (books.length > 0) {
      cachedBible = books;
      return cachedBible;
    }
  } catch (err) {
    console.warn("Could not load local Bible chunks, falling back to Supabase:", err);
  }

  // 2. Fallback to Supabase
  const allData: BibleVerseRow[] = [];
  let from = 0;
  const step = 1000;
  let fetchMore = true;

  // تقديرياً عدد آيات الكتاب المقدس بالأسفار القانونية الثانية حوالي 35,000 آية
  const TOTAL_ESTIMATED_VERSES = 35797;

  while (fetchMore) {
    const { data, error } = await supabase
      .from("bible_verses")
      .select("*")
      .order("id", { ascending: true })
      .range(from, from + step - 1);

    if (error) break;
    if (data && data.length > 0) {
      allData.push(...data);
      from += step;

      // تحديث نسبة التحميل
      if (onProgress) {
        const percent = Math.min(Math.round((allData.length / TOTAL_ESTIMATED_VERSES) * 100), 99);
        onProgress(percent);
      }

      if (data.length < step) fetchMore = false;
    } else fetchMore = false;
  }

  const booksMap = new Map<string, BookObj>();

  const canonicalOrder = CANONICAL_ORDER;
  allData.forEach((row) => {
    // حل مشكلة Genesis: نستخدم الاسم الإنجليزي كـ Key لو فشل الاختصار
    const abbrev = DB_NAME_TO_ABBREV[row.book_name] || lookupAbbrevByName(row.book_name) || row.book_name;

    if (!booksMap.has(abbrev)) {
      booksMap.set(abbrev, {
        abbrev: abbrev,
        name: bookNames[abbrev as keyof typeof bookNames] || row.book_name,
        chapters: [],
      });
    }

    const book = booksMap.get(abbrev)!;
    const chapterIndex = (row.chapter_number || 1) - 1;

    if (!book.chapters[chapterIndex]) {
      book.chapters[chapterIndex] = [];
    }

    book.chapters[chapterIndex].push({
      verse: row.verse_number,
      text_vocalized: row.vocalized_text ?? "",
      text_plain: row.plain_text ?? "",
    });
  });

  const sortedBooks = Array.from(booksMap.values()).sort((a, b) => {
    const indexA = canonicalOrder.indexOf(a.abbrev);
    const indexB = canonicalOrder.indexOf(b.abbrev);
    return (indexA === -1 ? 999 : indexA) - (indexB === -1 ? 999 : indexB);
  });

  if (onProgress) onProgress(100); // اكتمل التحميل
  cachedBible = sortedBooks;
  return cachedBible;
}

let cachedCopticBible: BookObj[] | null = null;

export const COPTIC_BOOK_NAMES: Record<string, { coptic: string; arabic: string; abbrev: string }> = {
  Genesis: { coptic: "Ϯⲅⲉⲛⲉⲥⲓⲥ", arabic: "التكوين", abbrev: "gn" },
  Exodus: { coptic: "Ⲡⲓⲉⲝⲟⲇⲟⲥ", arabic: "الخروج", abbrev: "ex" },
  Leviticus: { coptic: "Ⲡⲓⲗⲉⲩⲓⲧⲓⲕⲟⲛ", arabic: "اللاويين", abbrev: "lv" },
  Numeri: { coptic: "Ⲛⲓⲁⲣⲓⲑⲙⲟⲥ", arabic: "العدد", abbrev: "nm" },
  Deuteronomium: { coptic: "Ⲡⲓⲇⲉⲩⲧⲉⲣⲟⲛⲟⲙⲓⲟⲛ", arabic: "التثنية", abbrev: "dt" },
  Joshua: { coptic: "Ⲓⲏⲥⲟⲩ ⲡϣⲏⲣⲉ ⲛ̀Ⲛⲁⲩⲏ", arabic: "يشوع", abbrev: "js" },
  Judges: { coptic: "Ⲛⲓⲕⲣⲓⲧⲏⲥ", arabic: "القضاة", abbrev: "jd" },
  Ruth: { coptic: "Ⲣⲟⲩⲑ", arabic: "راعوث", abbrev: "rt" },
  Job: { coptic: "Ⲓⲱⲃ", arabic: "أيوب", abbrev: "job" },
  Iob: { coptic: "Ⲓⲱⲃ", arabic: "أيوب", abbrev: "job" },
  "1Samuel": { coptic: "Ⲥⲁⲙⲟⲩⲏⲗ Ⲁ̅", arabic: "صموئيل الأول", abbrev: "1sm" },
  "2Samuel": { coptic: "Ⲥⲁⲙⲟⲩⲏⲗ Ⲃ̅", arabic: "صموئيل الثاني", abbrev: "2sm" },
  Psalm151: { coptic: "Ⲡⲓⲯⲁⲗⲙⲟⲥ ⲣ̅ⲛ̅ⲁ̅", arabic: "المزمور 151", abbrev: "2ps" },
  DanielAdditions: { coptic: "Ⲇⲁⲛⲓⲏⲗ", arabic: "تتمة دانيال", abbrev: "2dn" },
  Psalmi: { coptic: "Ⲛⲓⲯⲁⲗⲙⲟⲥ", arabic: "المزامير", abbrev: "ps" },
  Proverbs: { coptic: "Ⲛⲓⲡⲁⲣⲟⲓⲙⲓⲁ", arabic: "الأمثال", abbrev: "pr" },
  Ecclesiastes: { coptic: "Ⲡⲓⲉⲕⲕⲗⲏⲥⲓⲁⲥⲧⲏⲥ", arabic: "الجامعة", abbrev: "ec" },
  Song: { coptic: "Ⲡϫⲱ ⲛ̀ⲧⲉ ⲛⲓϫⲱ", arabic: "نشيد الأنشاد", abbrev: "so" },
  Wisdom: { coptic: "Ϯⲥⲟⲫⲓⲁ ⲛ̀Ⲥⲟⲗⲟⲙⲱⲛ", arabic: "الحكمة", abbrev: "wi" },
  Sirach: { coptic: "Ϯⲥⲟⲫⲓⲁ ⲛ̀Ⲓⲏⲥⲟⲩ ⲡϣⲏⲣⲉ ⲛ̀Ⲥⲓⲣⲁⲭ", arabic: "يشوع بن سيراخ", abbrev: "sir" },
  Esther: { coptic: "Ⲉⲥⲑⲏⲣ", arabic: "أستير", abbrev: "es" },
  Judith: { coptic: "Ⲓⲟⲩⲇⲓⲑ", arabic: "يهوديت", abbrev: "jdt" },
  Tobit: { coptic: "Ⲧⲱⲃⲓⲧ", arabic: "طوبيا", abbrev: "to" },
  Baruch: { coptic: "Ⲃⲁⲣⲟⲩⲭ", arabic: "باروخ", abbrev: "bar" },
  Isaias: { coptic: "Ⲏⲥⲁⲏⲁⲥ", arabic: "إشعياء", abbrev: "is" },
  Ieremias: { coptic: "Ⲓⲉⲣⲉⲙⲓⲁⲥ", arabic: "إرميا", abbrev: "jr" },
  Lamentationes: { coptic: "Ⲛⲉϩⲡⲓ ⲛ̀Ⲓⲉⲣⲉⲙⲓⲁⲥ", arabic: "مراثي إرميا", abbrev: "la" },
  Ezechiel: { coptic: "Ⲓⲉⲍⲉⲕⲓⲏⲗ", arabic: "حزقيال", abbrev: "ez" },
  Daniel: { coptic: "Ⲇⲁⲛⲓⲏⲗ", arabic: "دانيال", abbrev: "dn" },
  Osee: { coptic: "Ⲱⲥⲏⲉ", arabic: "هوشع", abbrev: "ho" },
  Ioel: { coptic: "Ⲓⲱⲏⲗ", arabic: "يوئيل", abbrev: "jl" },
  Amos: { coptic: "Ⲁⲙⲱⲥ", arabic: "عاموس", abbrev: "am" },
  Abdias: { coptic: "Ⲁⲃⲇⲓⲟⲩ", arabic: "عوبديا", abbrev: "ob" },
  Ionas: { coptic: "Ⲓⲱⲛⲁⲥ", arabic: "يونان", abbrev: "jon" },
  Michaeas: { coptic: "Ⲙⲓⲭⲁⲓⲁⲥ", arabic: "ميخا", abbrev: "mic" },
  Nahum: { coptic: "Ⲛⲁⲟⲩⲙ", arabic: "ناحوم", abbrev: "na" },
  Habacuc: { coptic: "Ⲁⲙⲃⲁⲕⲟⲩⲙ", arabic: "حبقوق", abbrev: "hab" },
  Sophonias: { coptic: "Ⲥⲟⲫⲟⲛⲓⲁⲥ", arabic: "صفنيا", abbrev: "zep" },
  Aggaeus: { coptic: "Ⲁⲅⲅⲉⲟⲥ", arabic: "حجي", abbrev: "hg" },
  Zacharias: { coptic: "Ⲍⲁⲭⲁⲣⲓⲁⲥ", arabic: "زكريا", abbrev: "zec" },
  Malachias: { coptic: "Ⲙⲁⲗⲁⲭⲓⲁⲥ", arabic: "ملاخي", abbrev: "mal" },
  MAT: { coptic: "Ⲡⲓⲉⲩⲁⲅⲅⲉⲗⲓⲟⲛ ⲕⲁⲧⲁ Ⲙⲁⲧⲑⲉⲟⲛ", arabic: "إنجيل متى", abbrev: "mt" },
  MRK: { coptic: "Ⲡⲓⲉⲩⲁⲅⲅⲉⲗⲓⲟⲛ ⲕⲁⲧⲁ Ⲙⲁⲣⲕⲟⲛ", arabic: "إنجيل مرقس", abbrev: "mk" },
  LUK: { coptic: "Ⲡⲓⲉⲩⲁⲅⲅⲉⲗⲓⲟⲛ ⲕⲁⲧⲁ Ⲗⲟⲩⲕⲁⲛ", arabic: "إنجيل لوقا", abbrev: "lk" },
  JHN: { coptic: "Ⲡⲓⲉⲩⲁⲅⲅⲉⲗⲓⲟⲛ ⲕⲁⲧⲁ Ⲓⲱⲁⲛⲛⲏⲛ", arabic: "إنجيل يوحنا", abbrev: "jn" },
  ACT: { coptic: "Ⲛⲓⲡⲣⲁⲝⲓⲥ ⲛ̀ⲧⲉ ⲛⲓⲁ̀ⲡⲟⲥⲧⲟⲗⲟⲥ", arabic: "أعمال الرسل", abbrev: "ac" },
  ROM: { coptic: "Ⲡⲣⲟⲥ Ⲣⲱⲙⲉⲟⲩⲥ", arabic: "رومية", abbrev: "ro" },
  "1CO": { coptic: "Ⲡⲣⲟⲥ Ⲕⲟⲣⲓⲛⲑⲓⲟⲩⲥ Ⲁ̅", arabic: "كورنثوس الأولى", abbrev: "1co" },
  "2CO": { coptic: "Ⲡⲣⲟⲥ Ⲕⲟⲣⲓⲛⲑⲓⲟⲩⲥ Ⲃ̅", arabic: "كورنثوس الثانية", abbrev: "2co" },
  GAL: { coptic: "Ⲡⲣⲟⲥ Ⲅⲁⲗⲁⲧⲁⲥ", arabic: "غلاطية", abbrev: "ga" },
  EPH: { coptic: "Ⲡⲣⲟⲥ Ⲉⲫⲉⲥⲓⲟⲩⲥ", arabic: "أفسس", abbrev: "ep" },
  PHP: { coptic: "Ⲡⲣⲟⲥ Ⲫⲓⲗⲓⲡⲡⲏⲥⲓⲟⲩⲥ", arabic: "فيلبي", abbrev: "php" },
  COL: { coptic: "Ⲡⲣⲟⲥ Ⲕⲟⲗⲟⲥⲥⲁⲉⲓⲥ", arabic: "كولوسي", abbrev: "col" },
  "1TH": { coptic: "Ⲡⲣⲟⲥ Ⲑⲉⲥⲥⲁⲗⲟⲛⲓⲕⲉⲩⲥ Ⲁ̅", arabic: "تسالونيكي الأولى", abbrev: "1th" },
  "2TH": { coptic: "Ⲡⲣⲟⲥ Ⲑⲉⲥⲥⲁⲗⲟⲛⲓⲕⲉⲩⲥ Ⲃ̅", arabic: "تسالونيكي الثانية", abbrev: "2th" },
  "1TI": { coptic: "Ⲡⲣⲟⲥ Ⲧⲓⲙⲟⲑⲉⲟⲛ Ⲁ̅", arabic: "تيموثاوس الأولى", abbrev: "1ti" },
  "2TI": { coptic: "Ⲡⲣⲟⲥ Ⲧⲓⲙⲟⲑⲉⲟⲛ Ⲃ̅", arabic: "تيموثاوس الثانية", abbrev: "2ti" },
  TIT: { coptic: "Ⲡⲣⲟⲥ Ⲧⲓⲧⲟⲛ", arabic: "تيطس", abbrev: "ti" },
  PHM: { coptic: "Ⲡⲣⲟⲥ Ⲫⲓⲗⲏⲙⲟⲛⲁ", arabic: "فليمون", abbrev: "phm" },
  HEB: { coptic: "Ⲡⲣⲟⲥ Ϩⲉⲃⲣⲁⲓⲟⲩⲥ", arabic: "العبرانيين", abbrev: "hb" },
  JAS: { coptic: "Ⲓⲁⲕⲱⲃⲟⲥ", arabic: "يعقوب", abbrev: "ja" },
  "1PE": { coptic: "Ⲡⲉⲧⲣⲟⲥ Ⲁ̅", arabic: "بطرس الأولى", abbrev: "1pe" },
  "2PE": { coptic: "Ⲡⲉⲧⲣⲟⲥ Ⲃ̅", arabic: "بطرس الثانية", abbrev: "2pe" },
  "1JN": { coptic: "Ⲓⲱⲁⲛⲛⲏⲥ Ⲁ̅", arabic: "يوحنا الأولى", abbrev: "1jn" },
  "2JN": { coptic: "Ⲓⲱⲁⲛⲛⲏⲥ Ⲃ̅", arabic: "يوحنا الثانية", abbrev: "2jn" },
  "3JN": { coptic: "Ⲓⲱⲁⲛⲛⲏⲥ Ⲅ̅", arabic: "يوحنا الثالثة", abbrev: "3jn" },
  JUD: { coptic: "Ⲓⲟⲩⲇⲁ", arabic: "يهوذا", abbrev: "jude" },
  REV: { coptic: "Ϯⲁ̀ⲡⲟⲕⲁⲗⲩⲙⲯⲓⲥ ⲛ̀ⲧⲉ Ⲓⲱⲁⲛⲛⲏⲥ", arabic: "رؤيا يوحنا", abbrev: "re" },
};

/** A verse the Bohairic manuscripts do not contain (e.g. Jeremiah 10:6-10, absent from the Septuagint too). */
const COPTIC_LACUNA = /^\[?\s*(?:\.\.\.|…)\s*\]?$/;
export const COPTIC_LACUNA_NOTE = "(هذه الآية غير موجودة في المخطوطات القبطية البحيرية)";

/** Turns one raw Coptic book into a BookObj; the build step already gave its verses the numbers of the Arabic Bible. */
function processCopticBook(bookKey: string, chMap: CopticChapterMap): BookObj {
  const mapping = COPTIC_BOOK_NAMES[bookKey] || { coptic: bookKey, arabic: bookKey, abbrev: bookKey.toLowerCase() };
  const count = Math.max(0, ...Object.keys(chMap || {}).map(Number));
  // A chapter that did not survive stays in its place, empty: chapter n is always at n - 1.
  const chapters = Array.from({ length: count }, (_, i) =>
    Object.entries(chMap[String(i + 1)] ?? {})
      .map(([n, v]): VerseObj => {
        const text = (v.coptic || "").trim();
        if (!text || COPTIC_LACUNA.test(text)) return { verse: Number(n), text_vocalized: COPTIC_LACUNA_NOTE, text_plain: "", text_coptic_arabic: "" };
        return { verse: Number(n), text_vocalized: text, text_plain: text, text_coptic_arabic: transliterateCopticToArabized(text), ...(v.last ? { last: v.last } : {}) };
      })
      .sort((a, b) => a.verse - b.verse),
  );
  return { abbrev: mapping.abbrev, name: `${mapping.coptic} (${mapping.arabic})`, chapters };
}

function processEnglishBook(entry: ResolvedEntry, { chapters, titles = {} }: EnglishChunk): BookObj {
  return {
    abbrev: entry.abbrev,
    name: entry.name,
    chapters: chapters.map((texts, c) =>
      texts
        .map((text, i): VerseObj => ({ verse: i + 1, text_vocalized: text, text_plain: text, ...(i === 0 && titles[c + 1] ? { title: titles[c + 1] } : {}) }))
        .filter((v) => v.text_plain),
    ),
  };
}

let cachedEnglishBible: BookObj[] | null = null;
export async function loadEnglishBible(onProgress?: (percent: number) => void): Promise<BookObj[]> {
  cachedEnglishBible ??= await loadAllBooks("en", onProgress);
  return cachedEnglishBible;
}

export async function loadCopticBible(onProgress?: (percent: number) => void): Promise<BookObj[]> {
  if (cachedCopticBible) return cachedCopticBible;
  cachedCopticBible = await loadAllBooks("cop", onProgress);
  return cachedCopticBible;
}

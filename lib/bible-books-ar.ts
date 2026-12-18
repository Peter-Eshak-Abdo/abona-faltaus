// Arabic names and common abbreviations of the 76-book Coptic Orthodox canon, keyed by the
// `bible_verses.book_name` values in Supabase. Pure data (no imports): used by the app, by
// `scripts/import-daily-verses.mts` (type-stripped Node) and by tests.

export interface ArabicBook {
  /** `bible_verses.book_name` */
  key: string;
  /** Display name, e.g. "إنجيل يوحنا". */
  name: string;
  /** Short name used in references, e.g. "يوحنا", "مزمور". */
  short: string;
  /** Abbreviations seen in Arabic Bibles and church material ("يو", "1كو", "سي"...). */
  abbr: string[];
}

const B = (key: string, name: string, short: string, abbr: string[]): ArabicBook => ({ key, name, short, abbr });

export const ARABIC_BOOKS: ArabicBook[] = [
  B("01-Genesis", "سفر التكوين", "التكوين", ["تك"]),
  B("02-Exodus", "سفر الخروج", "الخروج", ["خر"]),
  B("03-Leviticus", "سفر اللاويين", "اللاويين", ["لا"]),
  B("04-Numbers", "سفر العدد", "العدد", ["عد"]),
  B("05-Deuteronomy", "سفر التثنية", "التثنية", ["تث"]),
  B("06-Joshua", "سفر يشوع", "يشوع", ["يش"]),
  B("07-Judges", "سفر القضاة", "القضاة", ["قض"]),
  B("08-Ruth", "سفر راعوث", "راعوث", ["را"]),
  B("09-1-Samuel", "سفر صموئيل الأول", "1 صموئيل", ["1صم"]),
  B("10-2-Samuel", "سفر صموئيل الثاني", "2 صموئيل", ["2صم"]),
  B("11-1-Kings", "سفر الملوك الأول", "1 ملوك", ["1مل"]),
  B("12-2-Kings", "سفر الملوك الثاني", "2 ملوك", ["2مل"]),
  B("13-1-Chronicles", "سفر أخبار الأيام الأول", "1 أخبار", ["1أخ"]),
  B("14-2-Chronicles", "سفر أخبار الأيام الثاني", "2 أخبار", ["2أخ"]),
  B("15-Ezra", "سفر عزرا", "عزرا", ["عز"]),
  B("16-Nehmiah", "سفر نحميا", "نحميا", ["نح"]),
  B("17-tobit__deu", "سفر طوبيا", "طوبيا", ["طو"]),
  B("18-judith__deu", "سفر يهوديت", "يهوديت", ["يهو", "يهوديت"]),
  B("19-1-Esther", "سفر أستير", "أستير", ["أس", "اس"]),
  B("19-2-esther-the-rest__deu", "تتمة سفر أستير", "تتمة أستير", ["تتمةأس"]),
  B("20-Job", "سفر أيوب", "أيوب", ["أى", "أي", "اي"]),
  B("21-1-Psalms", "سفر المزامير", "مزمور", ["مز", "مزمور", "المزامير"]),
  B("21-2-Psalm-151__Deu", "المزمور 151", "مزمور 151", []),
  B("22-Proverbs", "سفر الأمثال", "الأمثال", ["أم", "ام"]),
  B("23-Ecclesiastes", "سفر الجامعة", "الجامعة", ["جا"]),
  B("24-Song-of-Songs", "سفر نشيد الأنشاد", "نشيد الأنشاد", ["نش"]),
  B("25-wisdom__deu", "سفر الحكمة", "الحكمة", ["حك"]),
  B("26-sirach__deu", "سفر يشوع بن سيراخ", "سيراخ", ["سي", "سيراخ"]),
  B("27-Isiah", "سفر إشعياء", "إشعياء", ["إش", "اش"]),
  B("28-Jeremiah", "سفر إرميا", "إرميا", ["إر", "ار"]),
  B("29-Lamentations", "سفر مراثي إرميا", "مراثي إرميا", ["مرا"]),
  B("30-baruch__deu", "سفر باروخ", "باروخ", ["با"]),
  B("31-Ezekiel", "سفر حزقيال", "حزقيال", ["حز"]),
  B("32-1-Daniel", "سفر دانيال", "دانيال", ["دا"]),
  B("32-2-daniel-the-rest__deu", "تتمة سفر دانيال", "تتمة دانيال", []),
  B("33-Hosea", "سفر هوشع", "هوشع", ["هو"]),
  B("34-Joel", "سفر يوئيل", "يوئيل", ["يؤ"]),
  B("35-Amos", "سفر عاموس", "عاموس", ["عا"]),
  B("36-Obadiah", "سفر عوبديا", "عوبديا", ["عو"]),
  B("37-Jonah", "سفر يونان", "يونان", ["يون"]),
  B("38-Micah", "سفر ميخا", "ميخا", ["مي"]),
  B("39-Nahum", "سفر ناحوم", "ناحوم", ["نا"]),
  B("40-Habakuk", "سفر حبقوق", "حبقوق", ["حب"]),
  B("41-Zephaniah", "سفر صفنيا", "صفنيا", ["صف"]),
  B("42-Haggai", "سفر حجي", "حجي", ["حج"]),
  B("43-Zechariah", "سفر زكريا", "زكريا", ["زك"]),
  B("44-Malachi", "سفر ملاخي", "ملاخي", ["ملا"]),
  B("45-first-maccabees__deu", "سفر المكابيين الأول", "1 المكابيين", ["1مك"]),
  B("46-second-maccabees__deu", "سفر المكابيين الثاني", "2 المكابيين", ["2مك"]),
  B("47-Matthew", "إنجيل متى", "متى", ["مت"]),
  B("48-Mark", "إنجيل مرقس", "مرقس", ["مر"]),
  B("49-Luke", "إنجيل لوقا", "لوقا", ["لو"]),
  B("50-John", "إنجيل يوحنا", "يوحنا", ["يو"]),
  B("51-Acts", "سفر أعمال الرسل", "أعمال الرسل", ["أع", "اع"]),
  B("52-Romans", "رسالة رومية", "رومية", ["رو"]),
  B("53-1-Corinthians", "رسالة كورنثوس الأولى", "1 كورنثوس", ["1كو"]),
  B("54-2-Corinthians", "رسالة كورنثوس الثانية", "2 كورنثوس", ["2كو"]),
  B("55-Galatians", "رسالة غلاطية", "غلاطية", ["غل"]),
  B("56-Ephesians", "رسالة أفسس", "أفسس", ["أف", "اف"]),
  B("57-Philipians", "رسالة فيلبي", "فيلبي", ["في"]),
  B("58-Colossians", "رسالة كولوسي", "كولوسي", ["كو"]),
  B("59-1-thessalonians", "رسالة تسالونيكي الأولى", "1 تسالونيكي", ["1تس"]),
  B("60-2-thessalonians", "رسالة تسالونيكي الثانية", "2 تسالونيكي", ["2تس"]),
  B("61-1-Timothy", "رسالة تيموثاوس الأولى", "1 تيموثاوس", ["1تى", "1تي"]),
  B("62-2-Timothy", "رسالة تيموثاوس الثانية", "2 تيموثاوس", ["2تى", "2تي"]),
  B("63-Titus", "رسالة تيطس", "تيطس", ["تي"]),
  B("64-Phillemon", "رسالة فليمون", "فليمون", ["فل"]),
  B("65-Hebrews", "الرسالة إلى العبرانيين", "العبرانيين", ["عب"]),
  B("66-James", "رسالة يعقوب", "يعقوب", ["يع"]),
  B("67-1-Peter", "رسالة بطرس الأولى", "1 بطرس", ["1بط"]),
  B("68-2-Peter", "رسالة بطرس الثانية", "2 بطرس", ["2بط"]),
  B("69-1-John", "رسالة يوحنا الأولى", "1 يوحنا", ["1يو"]),
  B("70-2-John", "رسالة يوحنا الثانية", "2 يوحنا", ["2يو"]),
  B("71-3-John", "رسالة يوحنا الثالثة", "3 يوحنا", ["3يو"]),
  B("72-Jude", "رسالة يهوذا", "يهوذا", ["يه", "يهوذا"]),
  B("73-Revelation", "سفر الرؤيا", "الرؤيا", ["رؤ"]),
];

export const BOOK_BY_KEY: Record<string, ArabicBook> = Object.fromEntries(ARABIC_BOOKS.map((b) => [b.key, b]));

/** Arabic display name for a `bible_verses.book_name`, falling back to the key without its number. */
export function arabicBookName(key: string): string {
  return BOOK_BY_KEY[key]?.name ?? key.replace(/^\d+-/, "");
}

// Lookup keys ignore spaces, the "سفر/إنجيل/رسالة" prefix, hamza forms and alef maqsura.
export function bookLookupKey(s: string): string {
  return s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/^\s*(?:ال)?(?:سفر|إنجيل|انجيل|رسالة|الرسالة إلى)\s+/, "")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, "");
}

const LOOKUP = new Map<string, ArabicBook>();
for (const b of ARABIC_BOOKS) {
  for (const a of [...b.abbr, b.short, b.name]) {
    const k = bookLookupKey(a);
    if (!LOOKUP.has(k)) LOOKUP.set(k, b); // abbreviations first: they win over a longer name's collision
  }
}

/** Resolves an abbreviation or a full/short Arabic book name ("1كو", "سفر التكوين", "يوحنا"). */
export function findArabicBook(token: string): ArabicBook | null {
  return LOOKUP.get(bookLookupKey(token)) ?? null;
}

/** `bible_verses.book_name` → the short code of the book in the bundled Bibles (lib/books.js). */
export const DB_NAME_TO_ABBREV: Record<string, string> = {
  "01-Genesis": "gn",
  "02-Exodus": "ex",
  "03-Leviticus": "lv",
  "04-Numbers": "nm",
  "05-Deuteronomy": "dt",
  "06-Joshua": "js",
  "07-Judges": "jd",
  "08-Ruth": "rt",
  "09-1-Samuel": "1sm",
  "10-2-Samuel": "2sm",
  "11-1-Kings": "1ki",
  "12-2-Kings": "2ki",
  "13-1-Chronicles": "1ch",
  "14-2-Chronicles": "2ch",
  "15-Ezra": "ezr",
  "16-Nehmiah": "ne",
  "17-tobit__deu": "to",
  "18-judith__deu": "jdt",
  "19-1-Esther": "es",
  "19-2-esther-the-rest__deu": "2es",
  "20-Job": "job",
  "21-1-Psalms": "ps",
  "21-2-Psalm-151__Deu": "2ps",
  "22-Proverbs": "pr",
  "23-Ecclesiastes": "ec",
  "24-Song-of-Songs": "so",
  "25-wisdom__deu": "wi",
  "26-sirach__deu": "sir",
  "27-Isiah": "is",
  "28-Jeremiah": "jr",
  "29-Lamentations": "la",
  "31-Ezekiel": "ez",
  "30-baruch__deu": "bar",
  "32-1-Daniel": "dn",
  "32-2-daniel-the-rest__deu": "2dn",
  "33-Hosea": "ho",
  "34-Joel": "jl",
  "35-Amos": "am",
  "36-Obadiah": "ob",
  "37-Jonah": "jon",
  "38-Micah": "mic",
  "39-Nahum": "na",
  "40-Habakuk": "hab",
  "41-Zephaniah": "zep",
  "42-Haggai": "hg",
  "43-Zechariah": "zec",
  "44-Malachi": "mal",
  "45-first-maccabees__deu": "1mac",
  "46-second-maccabees__deu": "2mac",
  "47-Matthew": "mt",
  "48-Mark": "mk",
  "49-Luke": "lk",
  "50-John": "jn",
  "51-Acts": "ac",
  "52-Romans": "ro",
  "53-1-Corinthians": "1co",
  "54-2-Corinthians": "2co",
  "55-Galatians": "ga",
  "56-Ephesians": "ep",
  "57-Philipians": "php",
  "58-Colossians": "col",
  "59-1-thessalonians": "1th",
  "60-2-thessalonians": "2th",
  "61-1-Timothy": "1ti",
  "62-2-Timothy": "2ti",
  "63-Titus": "ti",
  "64-Phillemon": "phm",
  "65-Hebrews": "hb",
  "66-James": "ja",
  "67-1-Peter": "1pe",
  "68-2-Peter": "2pe",
  "69-1-John": "1jn",
  "70-2-John": "2jn",
  "71-3-John": "3jn",
  "72-Jude": "jude",
  "73-Revelation": "re"
};

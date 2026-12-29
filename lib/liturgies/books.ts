// lib/liturgies/books.ts — composes today's Mass and Tasbeha books from the St. Mary Elnozha decks.
// Client-safe: works on public/liturgy-data/catalog.json (no deck contents needed to compose).

import type { LiturgicalDay, OccasionKey } from "@/lib/coptic-liturgical-engine";

export type Role = "priest" | "deacon" | "people" | "reader" | "all";
export const ROLES: Role[] = ["priest", "deacon", "people", "reader", "all"];

export interface DeckVerse {
  arabic: string;
  coptic?: string;
  coptic_arabic?: string;
  slide_number: number;
}
export interface DeckSection {
  id: string;
  title: { arabic: string };
  speaker: Role;
  type: string;
  rubric?: { arabic: string };
  verses: DeckVerse[];
  start_slide: number;
}
export interface DeckLink {
  label: string;
  deck: string;
  afterSection: string | null;
}
export interface Deck {
  id: string;
  title: string;
  folder: string;
  path: string;
  slides: number;
  sections: DeckSection[];
  links: DeckLink[];
}
export interface DeckMeta {
  id: string;
  title: string;
  folder: string;
  path: string;
  slides: number;
  sections: number;
  verses: number;
  roles: Partial<Record<Role, number>>;
}
export interface Catalog {
  version: string;
  decks: DeckMeta[];
}

export type ServiceKind =
  | "tasbeha_vespers" | "tasbeha_midnight" | "tasbeha_day" | "tasbeha_feast" | "matins_doxology"
  | "vespers" | "matins" | "procession" | "laqqan" | "agpeya" | "liturgy" | "faithful" | "distribution"
  | "veneration" | "hour" | "readings" | "other";

export interface BookPart {
  deckId: string;
  /** What the part is ("رفع بخور باكر"); the deck title when the service has no generic name. */
  title: string;
  /** The source deck's own title, when it says more than {@link title}. */
  deckTitle?: string;
  kind: ServiceKind;
  note?: string;
  /** Only the sections with one of these titles belong to the day (the feast Psalis come in one deck for the year). */
  sections?: string[];
}
export interface Book {
  kind: "mass" | "tasbeha";
  title: string;
  parts: BookPart[];
}

export const DATA_BASE = "/liturgy-data";
export const deckUrl = (id: string) => `${DATA_BASE}/decks/${id}.json`;

const OCCASION_FOLDER: Record<OccasionKey, string> = {
  annual: "00", st_mary: "00", nayrouz: "01", cross: "02", kiahk: "03", nativity_paramoun: "04", nativity: "05",
  nativity_octave: "06", circumcision: "07", theophany_paramoun: "08", theophany: "09", cana: "10",
  great_lent: "11", presentation: "12", annunciation: "13", pascha: "14", resurrection: "15",
  pentecost_period: "16", ascension_period: "17", pentecost: "18", entry_egypt: "19", apostles_fast: "20",
  apostles_feast: "21", transfiguration: "22", monthly_29: "23",
};

export const OCCASION_LABELS: Record<OccasionKey, string> = {
  annual: "الطقس السنوي", st_mary: "صوم وأعياد السيدة العذراء", nayrouz: "عيد النيروز (حتى 16 توت)",
  cross: "عيد الصليب", kiahk: "شهر كيهك", nativity_paramoun: "برمون عيد الميلاد", nativity: "عيد الميلاد المجيد",
  nativity_octave: "من عيد الميلاد إلى الختان", circumcision: "عيد الختان", theophany_paramoun: "برمون عيد الغطاس",
  theophany: "عيد الغطاس المجيد", cana: "عيد عرس قانا الجليل", great_lent: "الصوم الكبير وصوم نينوى",
  presentation: "عيد دخول المسيح الهيكل", annunciation: "عيد البشارة", pascha: "البصخة المقدسة (أسبوع الآلام)",
  resurrection: "عيد القيامة المجيد", pentecost_period: "الخماسين المقدسة", ascension_period: "من الصعود إلى العنصرة",
  pentecost: "عيد العنصرة", entry_egypt: "عيد دخول المسيح أرض مصر", apostles_fast: "صوم الرسل",
  apostles_feast: "عيد الرسل", transfiguration: "عيد التجلي", monthly_29: "تذكار 29 من الشهر القبطي",
};

const ANNUAL_VARIANT_FOLDER: Record<LiturgicalDay["annualVariant"], string> = {
  "tout-hator": "توت،بابه،هاتور",
  "toba-amshir": "شهرى طوبه و أمشير",
  "abib-nasie": "أبيب مسرى و نسئ",
};

const WEEKDAY_FILE = ["يوم الأحد", "يوم الأثنين", "يوم الثلاثاء", "يوم الاربعاء", "يوم الخميس", "يوم الجمعة", "يوم السبت"];
const WEEKDAY_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export function kindOf(deck: Pick<DeckMeta, "title" | "path">): ServiceKind {
  const t = deck.title;
  if (/قراءات/.test(deck.path)) return "readings";
  if (/تسبحة\s*(?:عشية|صلاة المساء)/.test(t)) return "tasbeha_vespers";
  if (/تسبحة\s*(?:نصف الليل|و باكر)/.test(t)) return "tasbeha_midnight";
  if (/ذكصولوجية باكر/.test(t)) return "matins_doxology";
  if (/توزيع/.test(t)) return "distribution";
  if (/قداس المؤمني/.test(t)) return "faithful";
  if (/دورة/.test(t)) return "procession";
  if (/لقان/.test(t)) return "laqqan";
  if (/قداس/.test(t)) return "liturgy";
  if (/باكر/.test(t)) return "matins";
  if (/عشية|مساء|ليلة/.test(t)) return "vespers";
  if (/الساعة|يوم/.test(t)) return "hour";
  if (/تمجيد/.test(t)) return "veneration";
  return "other";
}

const PART_TITLES: Partial<Record<ServiceKind, string>> = {
  vespers: "رفع بخور عشية",
  matins: "رفع بخور باكر",
  procession: "الدورة",
  laqqan: "صلاة اللقان",
  agpeya: "صلوات الأجبية قبل القداس",
  liturgy: "القداس (تقديم الحمل وقداس الكلمة)",
  faithful: "قداس المؤمنين (الأنافورا)",
  distribution: "التوزيع",
  tasbeha_vespers: "تسبحة عشية",
  tasbeha_midnight: "تسبحة نصف الليل",
  matins_doxology: "ذكصولوجيات باكر",
};

/** Catalog lookups. */
export class DeckIndex {
  readonly catalog: Catalog;
  constructor(catalog: Catalog) {
    this.catalog = catalog;
  }
  byPath(prefix: string): DeckMeta | undefined {
    return this.catalog.decks.find((d) => d.path.startsWith(prefix));
  }
  inFolder(folder: string): DeckMeta[] {
    return this.catalog.decks.filter((d) => d.folder === folder).sort((a, b) => a.path.localeCompare(b.path, "ar"));
  }
  topFolder(code: string): string | undefined {
    const re = new RegExp(`^${code}\\s`);
    return this.catalog.decks.map((d) => d.folder.split("/")[0]).find((f) => re.test(f));
  }
}

function part(meta: DeckMeta | undefined, kind?: ServiceKind, note?: string): BookPart[] {
  if (!meta) return [];
  const k = kind ?? kindOf(meta);
  const generic = PART_TITLES[k];
  return [{ deckId: meta.id, title: generic ?? meta.title, deckTitle: generic && generic !== meta.title ? meta.title : undefined, kind: k, note }];
}

/** Folder holding today's books (annual variant, Lent sub-books, …). */
function occasionFolder(day: LiturgicalDay, idx: DeckIndex): string | undefined {
  const top = idx.topFolder(OCCASION_FOLDER[day.occasion]);
  if (!top) return undefined;
  if (day.occasion === "annual" || day.occasion === "st_mary") {
    return `${top}/${day.occasion === "st_mary" ? ANNUAL_VARIANT_FOLDER["abib-nasie"] : ANNUAL_VARIANT_FOLDER[day.annualVariant]}`;
  }
  if (day.occasion === "great_lent") {
    const sub = (name: string) => idx.catalog.decks.find((d) => d.folder.startsWith(`${top}/`) && d.folder.includes(name))?.folder;
    if (day.id === "rafaa_sunday") return sub("أحد الرفاع");
    if (day.id === "jonah_fast") return sub("صوم نينوى");
    if (day.id === "lazarus_saturday") return sub("سبت لعازر");
    if (day.weekday === 0 || day.weekday === 6 || day.daysFromEaster === -9) return sub("الأحاد و السبوت");
    return sub("أيام الصوم الكبير");
  }
  // 24 Bashans inside the Fifty Days has decks of its own, with the Resurrection's responses.
  if (day.occasion === "entry_egypt" && day.daysFromEaster >= 0 && day.daysFromEaster <= 49) {
    return idx.catalog.decks.find((d) => d.folder.includes("أرض مصر وقت الخماسين"))?.folder ?? top;
  }
  return top;
}

const AGPEYA = "صلوات متكررة/صلوات الأجبية للقداس/";

/** The hours of the Agpeya prayed before this day's Mass (none on the nights of the Nativity and the Resurrection). */
function agpeyaPart(day: LiturgicalDay, idx: DeckIndex): BookPart[] {
  const h = day.agpeyaHours;
  if (!h.length) return [];
  if (h.includes("compline")) return part(idx.byPath(`${AGPEYA}ثالثة للنوم`), "agpeya", "من الساعة الثالثة إلى النوم");
  if (h.includes("ninth")) return part(idx.byPath(`${AGPEYA}ثالثة و سادسةو تاسعة`), "agpeya", "يوم صوم: الساعات الثالثة والسادسة والتاسعة");
  if (h.includes("sixth")) return part(idx.byPath(`${AGPEYA}ثالثة و سادسة.`), "agpeya", "الساعتان الثالثة والسادسة");
  return part(idx.byPath("صلوات الأجبية/01 الساعة الثالثة"), "agpeya", "الساعة الثالثة فقط");
}

/** The decks of one Holy Week day (Palm Sunday … Joyous Saturday), in prayer order. */
function paschaParts(day: LiturgicalDay, idx: DeckIndex, top: string): BookPart[] {
  const dE = day.daysFromEaster;
  const inSub = (name: string) => {
    const folder = idx.catalog.decks.find((d) => d.folder.startsWith(`${top}/`) && d.folder.includes(name))?.folder;
    return folder ? idx.inFolder(folder).flatMap((d) => part(d)) : [];
  };
  const file = (name: string) => part(idx.catalog.decks.find((d) => d.folder === top && d.title.includes(name)));
  if (dE === -7) {
    const sunday = inSub("احد الشعانين");
    const mass = sunday.findIndex((p) => p.kind === "liturgy");
    return [...sunday.slice(0, mass), ...agpeyaPart(day, idx), ...sunday.slice(mass), ...file("ليلة الاثنين")];
  }
  if (dE === -6) return [...file("يوم الأثنين"), ...file("ليلة الثلاثاء")];
  if (dE === -5) return [...file("يوم الثلاثاء"), ...file("ليلة الأربعاء")];
  if (dE === -4) return [...file("يوم الأربعاء"), ...file("ليلة الخميس")];
  if (dE === -3) return [...inSub("خميس العهد"), ...file("ليلة الجمعة")];
  if (dE === -2) return inSub("الجمعة العظيمة");
  return inSub("سبت الفرح");
}

/** Today's Mass: incense of the eve and the morning, Agpeya, Liturgy, Liturgy of the Faithful, distribution. */
export function composeMassBook(day: LiturgicalDay, catalog: Catalog): Book {
  const idx = new DeckIndex(catalog);
  const title = `قداس ${day.nameAr}`;
  const top = idx.topFolder(OCCASION_FOLDER[day.occasion]);
  if (day.occasion === "pascha" && top) return { kind: "mass", title: day.nameAr, parts: paschaParts(day, idx, top) };

  const folder = occasionFolder(day, idx);
  const decks = folder ? idx.inFolder(folder) : [];
  const first = (k: ServiceKind) => decks.find((d) => kindOf(d) === k);
  const annual = idx.topFolder("00");

  const annualDeck = (k: ServiceKind) => (annual ? idx.inFolder(`${annual}/${ANNUAL_VARIANT_FOLDER[day.annualVariant]}`).find((d) => kindOf(d) === k) : undefined);
  const lentWeekend = day.occasion === "great_lent" && !!folder && /الأحاد و السبوت/.test(folder);

  // In Great Lent incense is raised in the evening for the Sundays only (Saturday evening and Sunday evening), in the
  // fast of Nineveh for the Monday only. The evening of the Resurrection is prayed on the feast itself, not on its eve.
  const evening = first("vespers");
  const noEve = (lentWeekend && day.weekday !== 0) || (day.id === "jonah_fast" && day.weekday !== 1);
  const eve = noEve || day.id === "easter" ? undefined : evening;
  // Lazarus Saturday has no matins deck of its own: the Lent Saturdays' one is prayed.
  const matins =
    first("matins") ??
    (top ? idx.catalog.decks.find((d) => d.folder.startsWith(top) && kindOf(d) === "matins" && /الأحاد و السبوت/.test(d.folder)) : undefined) ??
    annualDeck("matins");
  const liturgy = first("liturgy") ?? annualDeck("liturgy");
  // The blessing of the water is on the Theophany itself. The decks are numbered in prayer order: it comes before
  // matins at the Theophany, after it on the feast of the Apostles.
  const extras = decks.filter((d) => kindOf(d) === "procession" || (kindOf(d) === "laqqan" && day.id !== "theophany_2"));
  const morning = [...(matins ? [matins] : []), ...extras].sort((x, y) => (x.folder === y.folder ? x.path.localeCompare(y.path, "ar") : 0));
  const kneeling = day.id === "pentecost" ? decks.find((d) => /^06 .*السجدة/.test(d.path.split("/").pop() ?? "")) : undefined;

  const parts: BookPart[] = [
    ...part(eve, "vespers", lentWeekend ? "تُصلّى مساء السبت ومساء الأحد" : "تُصلّى مساء اليوم السابق"),
    ...morning.flatMap((d) => part(d)),
    ...agpeyaPart(day, idx),
    ...part(liturgy, "liturgy"),
    ...part(idx.byPath("صلوات متكررة/القداس/قداس المؤمنيين"), "faithful"),
    ...part(distributionDeck(day, idx, decks), "distribution"),
    ...(day.id === "easter" ? part(evening, "vespers", "تُصلّى مساء يوم العيد") : []),
    ...part(kneeling, "other", "تُصلّى مساء يوم العيد").map((p) => ({ ...p, title: "صلاة السجدة", deckTitle: undefined })),
  ];
  if (day.occasion === "st_mary") {
    const veneration = idx.topFolder("24");
    if (veneration) parts.push(...part(idx.byPath(`${veneration}/01 `), "veneration", "تُقام مساء اليوم السابق في صوم السيدة العذراء"));
  }
  return { kind: "mass", title, parts };
}

function distributionDeck(day: LiturgicalDay, idx: DeckIndex, decks: DeckMeta[]): DeckMeta | undefined {
  const annual = idx.topFolder("00");
  const common = idx.byPath(`${annual}/التوزيع السنوى`);
  const inTop = (code: OccasionKey) => idx.catalog.decks.find((d) => d.folder === idx.topFolder(OCCASION_FOLDER[code]) && kindOf(d) === "distribution");
  // The folder of Abib–Nasie also holds the distribution of St. Mary's fast: it is for the fast alone.
  if (day.occasion === "annual") return common;
  if (day.occasion === "st_mary") return idx.byPath(`${annual}/${ANNUAL_VARIANT_FOLDER["abib-nasie"]}/توزيع صوم السيدة العذراء`) ?? common;
  return decks.find((d) => kindOf(d) === "distribution") ?? inTop(day.occasion === "nativity_octave" ? "nativity" : day.occasion) ?? common;
}

/** The feast's own Psalis and doxologies, by section title: one deck holds those of the whole year. */
interface FeastHymns {
  adam?: string;
  watos?: string;
  doxologies: string[];
}
function feastHymns(day: LiturgicalDay): FeastHymns | null {
  const both = (name: string, ...doxologies: string[]): FeastHymns => ({ adam: `إبصالية آدام ${name}`, watos: `إبصالية واطس ${name}`, doxologies });
  const RISEN = ["ذكصولوجية عيد القيامة", "ذكصولوجية لسبت الفرح و للقيامة"];
  if (day.id === "lazarus_saturday") return { watos: "إبصالية واطس لسبت للعازر", doxologies: ["ذكصولوجية سبت لعازر"] };
  switch (day.occasion) {
    case "nayrouz": return both("لعيد النيروز", "ذكصولوجية عيد النيروز", "ذكصولوجية جميع الشهداء");
    case "cross": return both("لعيد الصليب", "ذكصولوجية عيد الصليب");
    case "nativity_octave": return { doxologies: ["ذكصولوجية عيد الميلاد الأولى"] };
    case "circumcision": return both("لعيدى الختان ودخول المسيح الهيكل", "ذكصولوجية عيد الختان");
    case "presentation": return both("لعيدى الختان ودخول المسيح الهيكل", "ذكصولوجية عيد دخول المسيح الهيكل");
    case "cana": return both("لعيد عرس قانا الجليل", "ذكصولوجية عيد عرس قانا الجليل");
    case "annunciation": return both("لعيد البشارة", "ذكصولوجية عيد البشارة");
    case "pentecost_period": {
      const fifty = both("للخماسين", ...RISEN);
      if (day.daysFromEaster === 1) return { ...fifty, adam: "إبصالية آدام لشم النسيم" };
      return day.daysFromEaster === 7 ? { ...fifty, adam: "إبصالية آدام لأحد توما" } : fifty;
    }
    case "ascension_period":
      return both(day.id === "ascension" ? "لعيد الصعود" : "للفترة ما بين الصعود والعنصرة", "ذكصولوجية عيد الصعود", "ذكصولوجية عيد القيامة");
    case "pentecost": return both("لعيد العنصرة", "ذكصولوجية عيد حلول الروح القدس");
    case "apostles_fast": return both("لصوم الرسل");
    case "entry_egypt": return both("لعيد دخول المسيح أرض مصر", "ذكصولوجيه عيد دخول المسيح أرض مصر");
    case "transfiguration": return both("لعيد التجلي", "ذكصولوجية عيد التجلى");
    case "monthly_29":
      return both("لتذكار البشارة و الميلاد و القيامة", "ذكصولوجية عيد البشارة", "ذكصولوجية عيد الميلاد الأولى", "ذكصولوجية عيد القيامة");
    default: return null;
  }
}

const isAdamDay = (day: LiturgicalDay) => day.weekday <= 2;

/** The folder with this season's Psali and Theotokia of each weekday (Lent, Nativity, Theophany and Kiahk have their own). */
function weekdayFolder(day: LiturgicalDay, idx: DeckIndex): string {
  const top = idx.topFolder(OCCASION_FOLDER[day.occasion]);
  const own =
    day.occasion === "kiahk" ? `${idx.topFolder("26")}/الأيام`
    : day.occasion === "great_lent" && day.id !== "rafaa_sunday" ? `${top}/تسبحة الصوم/الأيام`
    : `${top}/الأيام`;
  return idx.catalog.decks.some((d) => d.folder === own) ? own : `${idx.topFolder("25")}/الأيام`;
}

/** Today's Tasbeha: vespers, midnight (with the weekday Psali/Theotokia), the feast's Psali and doxologies, matins. */
export function composeTasbehaBook(day: LiturgicalDay, catalog: Catalog): Book {
  const idx = new DeckIndex(catalog);
  const title = `تسبحة ${day.nameAr}`;
  const dE = day.daysFromEaster;
  // From the Monday of Holy Week to Great Friday the hours of the Pascha take the place of the praises.
  if (dE >= -6 && dE <= -2) return { kind: "tasbeha", title, parts: [] };

  const generalFolder = idx.topFolder("25");
  const general = generalFolder ? idx.inFolder(generalFolder) : [];
  const top = idx.topFolder(OCCASION_FOLDER[day.occasion]);
  const own = top ? idx.catalog.decks.filter((d) => (d.folder === top || d.folder.startsWith(`${top}/`)) && !d.folder.includes("تسبحة الصوم")) : [];
  const pick = (k: ServiceKind, ...pools: DeckMeta[][]) => pools.flat().find((d) => kindOf(d) === k);

  if (day.id === "joyous_saturday") return { kind: "tasbeha", title, parts: part(own.find((d) => /سبت النور/.test(d.title) && kindOf(d) === "tasbeha_midnight"), "tasbeha_midnight") };

  const lentFolder = day.occasion === "great_lent" && day.id !== "rafaa_sunday" ? `${top}/تسبحة الصوم` : null;
  const lent = lentFolder ? idx.inFolder(lentFolder) : [];
  const kiahkFolder = idx.topFolder("26");
  const kiahk = day.occasion === "kiahk" && kiahkFolder ? idx.inFolder(kiahkFolder) : [];

  // Lent has a vespers praise for its Sundays only; Lazarus Saturday and Nineveh's Monday keep the usual one.
  const lentWeekday = !!lentFolder && day.weekday !== 0 && day.id !== "lazarus_saturday" && !(day.id === "jonah_fast" && day.weekday === 1);
  const vespers = lentWeekday || day.id === "easter" ? undefined : pick("tasbeha_vespers", day.weekday === 0 ? lent : [], own, general);
  const midnight = pick("tasbeha_midnight", lent, own, kiahk, general);
  // The feasts of the Nativity, Theophany and Resurrection have no morning doxology (it is sung as the "seven ways").
  const matins = ["nativity", "theophany", "easter"].includes(day.id) ? undefined : pick("matins_doxology", lent, general);
  // Palm Sunday's and the Resurrection's own books already hold the Sunday Theotokia.
  const wholeBook = day.id === "palm_sunday" || day.id === "easter";
  const days = weekdayFolder(day, idx);
  const weekdayDeck = wholeBook ? undefined : idx.catalog.decks.find((d) => d.folder === days && d.title === WEEKDAY_FILE[day.weekday]);

  const hymns = feastHymns(day);
  const feastDeck = (name: string) => idx.byPath(`${generalFolder}/المناسبات و الأعياد/${name}`);
  const psali = hymns && (isAdamDay(day) ? hymns.adam : hymns.watos);
  const feast: BookPart[] = [];
  if (kiahk.length) feast.push(...part(kiahk.find((d) => /مديح السجود يليق/.test(d.title)), "tasbeha_feast"));
  if (psali) feast.push(...part(feastDeck(isAdamDay(day) ? "ابصاليات الأعياد أدام" : "ابصاليات الأعياد واطس"), "tasbeha_feast").map((p) => ({ ...p, title: psali, deckTitle: undefined, sections: [psali] })));
  if (day.occasion === "st_mary") {
    const mary = (name: string) => part(idx.byPath(`${idx.topFolder("24")}/${name}`), "tasbeha_feast");
    if (isAdamDay(day)) feast.push(...mary("30 إبصالية آدام"));
    else if (day.id === "assumption") feast.push(...mary("إبصالية العيد الواطس"));
    if (day.id === "assumption") feast.push(...mary("دفنار العيد"));
  }
  if (hymns?.doxologies.length) feast.push(...part(feastDeck("ذكصولوجيات الاعياد"), "tasbeha_feast").map((p) => ({ ...p, title: "ذكصولوجيات العيد", deckTitle: undefined, sections: hymns.doxologies })));

  const evening = day.id === "easter" ? pick("tasbeha_vespers", own) : day.id === "pentecost" ? own.find((d) => /تسبحة صلاة السجدة/.test(d.title)) : undefined;

  return {
    kind: "tasbeha",
    title,
    parts: [
      ...part(vespers, "tasbeha_vespers", lentFolder && day.weekday === 0 ? "تُصلّى مساء السبت ومساء الأحد" : "تُصلّى مساء اليوم السابق"),
      ...part(midnight, "tasbeha_midnight"),
      ...part(weekdayDeck, "tasbeha_day").map((p) => ({ ...p, title: `إبصالية وثيئوطوكية يوم ${WEEKDAY_AR[day.weekday]}`, deckTitle: undefined })),
      ...feast,
      ...part(matins, "matins_doxology"),
      ...part(evening, "tasbeha_vespers", "تُصلّى مساء يوم العيد").map((p) => ({ ...p, title: evening?.title.trim() ?? p.title, deckTitle: undefined })),
    ],
  };
}

/** The sections of a deck that belong to the day (all of them, unless the part names some). */
export function sectionsOf(deck: Pick<Deck, "sections">, part: Pick<BookPart, "sections"> | undefined): DeckSection[] {
  const wanted = part?.sections;
  if (!wanted) return deck.sections;
  const own = deck.sections.filter((s) => wanted.includes(s.title.arabic.trim()));
  return own.length ? own : deck.sections;
}

/** Which live Katameros readings a link to a readings deck stands for. */
export function readingSlotsFor(label: string, targetPath: string): Array<"v_psalm" | "v_gospel" | "m_psalm" | "m_gospel" | "pauline" | "catholic" | "acts" | "synaxarium" | "l_psalm" | "l_gospel"> {
  const s = `${label} ${targetPath}`;
  if (/عشية/.test(s)) return ["v_psalm", "v_gospel"];
  if (/باكر/.test(s)) return ["m_psalm", "m_gospel"];
  if (/بولس|كاثوليكون|إبركسيس|ابركسيس/.test(s)) return ["pauline", "catholic", "acts"];
  if (/سنكسار/.test(s)) return ["synaxarium"];
  if (/المزمور|الإنجيل|الانجيل/.test(s)) return ["l_psalm", "l_gospel"];
  return [];
}

export type ReadingSlot = ReturnType<typeof readingSlotsFor>[number];

export type ResolvedLink =
  | { type: "readings"; label: string; slots: ReadingSlot[]; deckId: string }
  | { type: "deck"; label: string; deckId: string };

const ADAM = /آدام|الأدام|ادام/;
const WATOS = /واطس/;

/**
 * The deck's links to other decks that apply on this day, keyed by the section they follow ("" = end of deck).
 * Drops: links to decks already in the book, the Sunday/weekday readings variant that does not apply,
 * the Adam/Watos Aspasmos that does not apply (Adam: Sunday–Tuesday, Watos: Wednesday–Saturday), the Theotokias of
 * the other weekdays (the vespers praise takes the day it is prayed on: Saturday's for a Sunday), the year's feast
 * Psalis (the feast's own is a part of the book), and duplicates. Readings decks become live Katameros readings.
 */
export function resolveLinks(deck: Pick<Deck, "links" | "title">, day: LiturgicalDay, book: Book, catalog: Catalog): Map<string, ResolvedLink[]> {
  const inBook = new Set(book.parts.map((p) => p.deckId));
  const byId = new Map(catalog.decks.map((d) => [d.id, d]));
  const adamDay = isAdamDay(day);
  const idx = new DeckIndex(catalog);
  const vespersPraise = kindOf({ title: deck.title, path: "" }) === "tasbeha_vespers";
  const lentSunday = day.occasion === "great_lent" && day.weekday === 0 && day.id !== "rafaa_sunday";
  const out = new Map<string, ResolvedLink[]>();
  const seen = new Set<string>();
  let actsAnchor: string | null = null;
  const deferred: Array<{ link: ResolvedLink; afterSynaxarium: boolean }> = [];

  for (const l of deck.links) {
    let target = byId.get(l.deck);
    if (!target) continue;
    if (/\/الأيام$/.test(target.folder) && /^يوم /.test(target.title)) {
      const own = WEEKDAY_FILE.findIndex((name) => target?.title.startsWith(name));
      const wanted = vespersPraise ? (day.weekday + 6) % 7 : day.weekday;
      // Lent's vespers praise is for Saturday evening and for Sunday evening: both are of the Sunday.
      if (own !== wanted && !(vespersPraise && lentSunday && own === 0)) continue;
      const folder = weekdayFolder(day, idx);
      const name = target.title;
      if (target.folder !== folder) target = catalog.decks.find((d) => d.folder === folder && d.title === name) ?? target;
    }
    if (inBook.has(target.id) || /المناسبات و الأعياد$/.test(target.folder)) continue;
    if (/طروحات أحاد/.test(target.title) && day.weekday !== 0) continue;
    const text = `${l.label} ${target.path}`;
    if (/صلوات الأجبية للقداس/.test(target.path)) continue; // the Agpeya hours are their own part
    if (/الأيام\)|قراءات الأيام/.test(text) && day.readings !== "weekday") continue;
    if (/الأحاد\)|قراءات الأحاد/.test(text) && day.readings !== "sunday") continue;
    if (ADAM.test(text) && !adamDay) continue;
    if (WATOS.test(text) && adamDay) continue;
    const key = `${l.afterSection ?? ""}|${target.id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    let link: ResolvedLink = { type: "deck", label: l.label || target.title, deckId: target.id };
    // The psalm and Gospel of St. Mary's evenings are listed per date: they are the day's own vespers readings.
    if (/مزمور و إنجيل عشية/.test(target.title)) link = { type: "readings", label: "مزمور وإنجيل عشية", slots: ["v_psalm", "v_gospel"], deckId: target.id };
    else if (/قراءات/.test(target.path)) {
      const slots = readingSlotsFor(l.label, target.path);
      if (slots.length) link = { type: "readings", label: l.label.replace(/\s*\((?:الأيام|الأحاد)\)/, ""), slots, deckId: target.id };
    }
    if (link.type === "readings" && link.slots.includes("acts")) actsAnchor = l.afterSection ?? "";
    if (l.afterSection === null && (link.type === "readings" ? link.slots.includes("synaxarium") : /السنكسار/.test(text))) {
      deferred.push({ link, afterSynaxarium: true });
      continue;
    }
    const k = l.afterSection ?? "";
    out.set(k, [...(out.get(k) ?? []), link]);
  }

  for (const { link } of deferred) {
    if (actsAnchor === null) {
      out.set("", [...(out.get("") ?? []), link]);
      continue;
    }
    const list = out.get(actsAnchor) ?? [];
    const acts = list.find((x): x is Extract<ResolvedLink, { type: "readings" }> => x.type === "readings" && x.slots.includes("acts"));
    if (link.type === "readings" && acts) {
      if (!acts.slots.includes("synaxarium")) acts.slots = [...acts.slots, "synaxarium"];
    } else {
      out.set(actsAnchor, [...list, link]);
    }
  }
  return out;
}

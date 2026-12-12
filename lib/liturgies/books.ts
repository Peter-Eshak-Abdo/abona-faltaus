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
  constructor(readonly catalog: Catalog) {}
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
    if (day.id === "jonah_fast") return sub("صوم نينوى");
    if (day.id === "lazarus_saturday") return sub("سبت لعازر");
    if (day.weekday === 0 || day.weekday === 6 || day.daysFromEaster === -9) return sub("الأحاد و السبوت");
    return sub("أيام الصوم الكبير");
  }
  return top;
}

/** The decks of one Holy Week day (Palm Sunday … Joyous Saturday), in prayer order. */
function paschaParts(day: LiturgicalDay, idx: DeckIndex, top: string): BookPart[] {
  const dE = day.daysFromEaster;
  const inSub = (name: string) => {
    const folder = idx.catalog.decks.find((d) => d.folder.startsWith(`${top}/`) && d.folder.includes(name))?.folder;
    return folder ? idx.inFolder(folder).flatMap((d) => part(d)) : [];
  };
  const file = (name: string) => part(idx.catalog.decks.find((d) => d.folder === top && d.title.includes(name)));
  if (dE === -7) return [...inSub("احد الشعانين"), ...file("ليلة الاثنين")];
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

  const vespers = first("vespers");
  // Lazarus Saturday has no matins deck of its own: the Lent Saturdays' one is prayed.
  const matins =
    first("matins") ??
    (top ? idx.catalog.decks.find((d) => d.folder.startsWith(top) && kindOf(d) === "matins" && /الأحاد و السبوت/.test(d.folder)) : undefined) ??
    (annual ? idx.inFolder(`${annual}/${ANNUAL_VARIANT_FOLDER[day.annualVariant]}`).find((d) => kindOf(d) === "matins") : undefined);
  const liturgy = first("liturgy") ?? (annual ? idx.inFolder(`${annual}/${ANNUAL_VARIANT_FOLDER[day.annualVariant]}`).find((d) => kindOf(d) === "liturgy") : undefined);
  const extras = decks.filter((d) => ["procession", "laqqan"].includes(kindOf(d)));
  const agpeya = idx.byPath(day.agpeyaHours.includes("ninth") ? "صلوات متكررة/صلوات الأجبية للقداس/ثالثة و سادسةو تاسعة" : "صلوات متكررة/صلوات الأجبية للقداس/ثالثة و سادسة.");
  const faithful = idx.byPath("صلوات متكررة/القداس/قداس المؤمنيين");
  let distribution = first("distribution");
  if (day.occasion === "st_mary") distribution = idx.byPath(`${annual}/${ANNUAL_VARIANT_FOLDER["abib-nasie"]}/توزيع صوم السيدة العذراء`);
  if (!distribution && day.occasion === "great_lent" && top) distribution = idx.catalog.decks.find((d) => d.folder === top && kindOf(d) === "distribution");
  if (!distribution) distribution = idx.byPath(`${annual}/التوزيع السنوى`);

  const parts: BookPart[] = [
    ...part(vespers, "vespers", "تُصلّى مساء اليوم السابق"),
    ...part(matins, "matins"),
    ...extras.flatMap((d) => part(d)),
    ...part(agpeya, "agpeya", day.agpeyaHours.includes("ninth") ? "يوم صوم: الساعات الثالثة والسادسة والتاسعة" : "الساعتان الثالثة والسادسة"),
    ...part(liturgy, "liturgy"),
    ...part(faithful, "faithful"),
    ...part(distribution, "distribution"),
  ];
  if (day.occasion === "st_mary") {
    const veneration = idx.topFolder("24");
    if (veneration) parts.push(...idx.inFolder(veneration).flatMap((d) => part(d, "veneration")));
  }
  return { kind: "mass", title, parts };
}

/** Today's Tasbeha: vespers, midnight (with the weekday Psali/Theotokia), feast Psalis, matins doxologies. */
export function composeTasbehaBook(day: LiturgicalDay, catalog: Catalog): Book {
  const idx = new DeckIndex(catalog);
  const general = idx.topFolder("25");
  const kiahk = idx.topFolder("26");
  const top = idx.topFolder(OCCASION_FOLDER[day.occasion]);
  const own = top ? idx.catalog.decks.filter((d) => d.folder === top || d.folder.startsWith(`${top}/`)) : [];
  const lent = day.occasion === "great_lent" ? own.filter((d) => d.folder.includes("تسبحة الصوم")) : [];
  const pick = (k: ServiceKind, ...pools: DeckMeta[][]) => pools.flat().find((d) => kindOf(d) === k);
  const generalDecks = general ? idx.inFolder(general) : [];
  const kiahkDecks = kiahk ? idx.inFolder(kiahk) : [];
  const seasonal = day.occasion === "kiahk" ? kiahkDecks : [];

  const vespers = pick("tasbeha_vespers", lent, own, generalDecks);
  const midnight = pick("tasbeha_midnight", lent, own, seasonal, generalDecks);
  const matins = pick("matins_doxology", lent, generalDecks);
  const dayFolder = day.occasion === "kiahk" && kiahk ? `${kiahk}/الأيام` : general ? `${general}/الأيام` : "";
  const weekdayDeck = idx.catalog.decks.find((d) => d.folder === dayFolder && d.title === WEEKDAY_FILE[day.weekday]);
  const feasts = day.isFeast && general ? idx.catalog.decks.filter((d) => d.folder === `${general}/المناسبات و الأعياد`) : [];

  return {
    kind: "tasbeha",
    title: `تسبحة ${day.nameAr}`,
    parts: [
      ...part(vespers, "tasbeha_vespers"),
      ...part(midnight, "tasbeha_midnight"),
      ...part(weekdayDeck, "tasbeha_day").map((p) => ({ ...p, title: `إبصالية وثيئوطوكية يوم ${WEEKDAY_AR[day.weekday]}`, deckTitle: undefined })),
      ...feasts.flatMap((d) => part(d, "tasbeha_feast")),
      ...part(matins, "matins_doxology"),
    ],
  };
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
 * the Adam/Watos Aspasmos that does not apply (Adam: Sunday–Tuesday, Watos: Wednesday–Saturday),
 * and duplicates. Readings decks become live Katameros readings.
 */
export function resolveLinks(deck: Pick<Deck, "links">, day: LiturgicalDay, book: Book, catalog: Catalog): Map<string, ResolvedLink[]> {
  const inBook = new Set(book.parts.map((p) => p.deckId));
  const byId = new Map(catalog.decks.map((d) => [d.id, d]));
  const adamDay = day.weekday <= 2;
  const out = new Map<string, ResolvedLink[]>();
  const seen = new Set<string>();
  let actsAnchor: string | null = null;
  const deferred: Array<{ link: ResolvedLink; afterSynaxarium: boolean }> = [];

  for (const l of deck.links) {
    const target = byId.get(l.deck);
    if (!target || inBook.has(target.id)) continue;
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
    if (/قراءات/.test(target.path)) {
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

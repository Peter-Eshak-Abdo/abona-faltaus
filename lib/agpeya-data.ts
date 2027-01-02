// The hours of the Agpeya: names, times and what each one remembers. The prayers themselves are in public/data/agpeya
// (written by scripts/agpeya/build.mjs, which says where every text comes from).
import type { ParallelRow } from "@/components/reader/parallel";

export interface AgpeyaHour {
  id: string;
  order: number;
  nameAr: string;
  nameEn: string;
  nameCoptic: string;
  /** "06:00", or nothing for the Veil, which has no hour of the clock. */
  time?: string;
  themeAr: string;
  themeEn: string;
}

export const AGPEYA_HOURS: AgpeyaHour[] = [
  { id: "baker", order: 1, nameAr: "صلاة باكر", nameEn: "Prime (1st Hour)", nameCoptic: "Ϯϩⲟⲩⲣⲓ ⲛ̀ϣⲟⲣⲡ", time: "06:00", themeAr: "تذكار قيامة السيد المسيح والنور الحقيقي وخلقة العالم وبداية النهار", themeEn: "Commemoration of Christ's Resurrection & The True Light" },
  { id: "third", order: 2, nameAr: "صلاة الساعة الثالثة", nameEn: "Terce (3rd Hour)", nameCoptic: "Ϯϩⲟⲩⲣⲓ ⲛ̀ϣⲟⲙⲧ", time: "09:00", themeAr: "تذكار حلول الروح القدس على التلاميذ الأطهار ومحاكمة بيلاطس للرب يسوع", themeEn: "Commemoration of the Descent of the Holy Spirit & Christ before Pilate" },
  { id: "sixth", order: 3, nameAr: "صلاة الساعة السادسة", nameEn: "Sext (6th Hour)", nameCoptic: "Ϯϩⲟⲩⲣⲓ ⲛ̀ⲥⲟ", time: "12:00", themeAr: "تذكار صلب ربنا ومخلصنا يسوع المسيح على عود الصليب وظلمة منتصف النهار", themeEn: "Commemoration of Christ's Crucifixion on the Holy Cross" },
  { id: "ninth", order: 4, nameAr: "صلاة الساعة التاسعة", nameEn: "None (9th Hour)", nameCoptic: "Ϯϩⲟⲩⲣⲓ ⲛ̀ⲯⲓⲧ", time: "15:00", themeAr: "تذكار موت المسيح بالجسد على الصليب وقبول توبة اللص اليمين وخلاص البشرية", themeEn: "Commemoration of Christ's Bodily Death & The Repentant Thief" },
  { id: "sunset", order: 5, nameAr: "صلاة الغروب", nameEn: "Vespers (11th Hour)", nameCoptic: "Ϯϩⲟⲩⲣⲓ ⲛ̀ⲙⲉⲧⲟⲩⲁⲓ", time: "17:00", themeAr: "تذكار إنزال جسد الرب يسوع الأقدس من على الصليب وتكفينه بالطيب", themeEn: "Commemoration of Taking Down Christ's Body from the Cross" },
  { id: "sleep", order: 6, nameAr: "صلاة النوم", nameEn: "Compline (12th Hour)", nameCoptic: "Ϯϩⲟⲩⲣⲓ ⲛ̀ⲙⲉⲧⲥⲛⲟⲩϯ", time: "18:00", themeAr: "تذكار دفن جسد المخلص في القبر، وتذكر الموت والدينونة والوقوف أمام الديان العادل", themeEn: "Commemoration of Christ's Burial in the Tomb & Contemplation on Judgment" },
  { id: "veil", order: 7, nameAr: "صلاة الستار", nameEn: "Prayer of the Veil (Satar)", nameCoptic: "Ϯϩⲟⲩⲣⲓ ⲙ̀ⲡⲓⲕⲁⲧⲁⲡⲉⲧⲁⲥⲙⲁ", themeAr: "صلاة خاصة بالرهبان والكهنة، توبة عميقة وانسحاق وسهر مع الله ليلاً", themeEn: "Monastic canonical hour of deep repentance & vigilant contemplation" },
  { id: "midnight", order: 8, nameAr: "صلاة نصف الليل (الخدمات الثلاث)", nameEn: "Midnight Prayer (three watches)", nameCoptic: "Ϯϩⲟⲩⲣⲓ ⲛ̀ϯⲫⲁϣⲓ ⲛ̀ⲧⲉ ⲡⲓⲉϫⲱⲣϩ", time: "21:00", themeAr: "تذكار المجيء الثاني لربنا يسوع المسيح والسهر الروحي والاستعداد للقاء العريس", themeEn: "Commemoration of the Second Coming of Christ & Midnight Vigil" },
];

interface Both {
  ar: string;
  en: string;
}
export interface AgpeyaSection {
  id: string;
  kind: string;
  title: Both;
  psalm?: number;
  ref?: { book: string; chapter: number; from: number; to: number };
  /** The English is this site's own translation, not yet read by a priest. */
  translated?: boolean;
  rows: ParallelRow[];
}
export interface AgpeyaGroup {
  title?: Both;
  theme?: Both;
  prayer?: Both;
  ids: string[];
}
export type AgpeyaSections = Record<string, AgpeyaSection>;
export interface AgpeyaHourText {
  id: string;
  groups: AgpeyaGroup[];
  sections: AgpeyaSections;
}

/** The parts of an hour a reader can jump to. */
export function partOf(s: AgpeyaSection): "intro" | "psalms" | "gospel" | "litanies" | "conclusion" {
  if (s.kind === "psalm") return s.psalm === 50 ? "intro" : "psalms";
  if (s.kind.startsWith("gospel")) return "gospel";
  if (s.kind === "litany") return "litanies";
  if (["opening", "hour-intro", "come-let-us-worship", "thanksgiving"].includes(s.kind)) return "intro";
  return "conclusion";
}

// lib/design-concepts.ts — the three ideas for a new home page (/design-concepts): what each is, and the day they all show. Pure.
import { HOURS, prayerAt } from "@/lib/agpeya-hours";

export type Two = { ar: string; en: string };
export const CONCEPTS = [
  {
    id: "1",
    name: { ar: "المخطوطة القبطية المضيئة", en: "The Illuminated Coptic Manuscript" },
    idea: { ar: "الصفحة الرئيسية كتاب مفتوح: آية اليوم بالقبطي والعربي جنب بعض زي مخطوطات الأديرة، والأقسام فهرس بالأرقام القبطية.", en: "The home page is an open book: today's verse in Coptic beside Arabic, as in the monasteries' manuscripts, and the sections are an index in Coptic numerals." },
    fits: { ar: "اللي بيحب القراءة الهادية والتراث", en: "People who love quiet reading and heritage" },
    colours: ["#F3E7CB", "#6B1420", "#B98A2E", "#2E1A12", "#1F3B57"],
    care: { ar: "أزرار أقل وكلام أكتر، فالوصول لقسم معين محتاج نظرة في الفهرس.", en: "Fewer buttons and more text: finding a section takes a look at the index." },
  },
  {
    id: "2",
    name: { ar: "محراب النور", en: "The Mihrab of Light" },
    idea: { ar: "شباك زجاج معشّق فيه سبع شبابيك، واحد لكل ساعة من الأجبية. الزجاج بينوّر مع مرور اليوم، والساعة الحالية هي المضيئة.", en: "A stained-glass window with seven lights, one for each hour of the Agpeya. The glass fills with light as the day goes on, and the present hour shines." },
    fits: { ar: "الصلاة بالليل والشباب", en: "Prayer at night, and youth" },
    colours: ["#0A1030", "#1E3FA8", "#A81E3C", "#E7A93A", "#1E7A5F"],
    care: { ar: "غامق طول الوقت: أجمل بالليل، وأصعب شوية تحت الشمس.", en: "Dark all day: at its best at night, a little harder to read in the sun." },
  },
  {
    id: "3",
    name: { ar: "الدير الرقمي المعاصر", en: "The Contemporary Digital Monastery" },
    idea: { ar: "دير من الحجر الجيري وشمسه في مكانها الحقيقي، والمربعات بترتب نفسها: الصلاة والقراءات الصبح، الخدمة بعد الظهر، التسبحة بالليل.", en: "A limestone monastery with the sun where it really is, and tiles that arrange themselves: prayer and readings in the morning, service in the afternoon, psalmody at night." },
    fits: { ar: "الاستخدام اليومي السريع لكل الأعمار", en: "Quick daily use at every age" },
    colours: ["#E4DFD0", "#55602F", "#C79A3B", "#2B3018", "#A9C4CF"],
    care: { ar: "مكان المربعات بيتغير مع الوقت، فمحتاج تعوّد بسيط.", en: "The tiles change place with the time of day, which takes getting used to." },
  },
] as const satisfies readonly { id: string; name: Two; idea: Two; fits: Two; colours: readonly string[]; care: Two }[];
export type ConceptId = (typeof CONCEPTS)[number]["id"];

export type Period = "morning" | "midday" | "evening" | "night";
export const PERIODS: Record<Period, { hour: number; name: Two }> = {
  morning: { hour: 7, name: { ar: "الصبح", en: "Morning" } },
  midday: { hour: 13, name: { ar: "الظهر", en: "Midday" } },
  evening: { hour: 17, name: { ar: "الغروب", en: "Evening" } },
  night: { hour: 22, name: { ar: "الليل", en: "Night" } },
};
export const periodAt = (hour: number): Period => (hour >= 5 && hour < 11 ? "morning" : hour >= 11 && hour < 16 ? "midday" : hour >= 16 && hour < 20 ? "evening" : "night");

/** The hour that is prayed, its place among the seven, and how long until the next one. */
export function prayerNow(hour: number, minute: number) {
  const id = prayerAt(hour);
  const index = HOURS.findIndex((h) => h.id === id);
  const next = HOURS[(index + 1) % HOURS.length]!;
  const minutes = (next.from * 60 - (hour * 60 + minute) + 1440) % 1440;
  return { id, index, next: next.id, minutes };
}
/** "بعد ساعتين و10 دقايق" */
export function inTime(minutes: number, ar: boolean): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!ar) return `in ${[h && `${h} h`, m && `${m} min`].filter(Boolean).join(" ") || "a moment"}`;
  const hours = h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h > 10 ? `${h} ساعة` : `${h} ساعات`;
  const mins = m === 1 ? "دقيقة" : m === 2 ? "دقيقتين" : m > 10 ? `${m} دقيقة` : `${m} دقايق`;
  return h || m ? `بعد ${[h && hours, m && mins].filter(Boolean).join(" و")}` : "دلوقتي";
}

const ONES = ["", "ⲁ", "ⲃ", "ⲅ", "ⲇ", "ⲉ", "ⲋ", "ⲍ", "ⲏ", "ⲑ"];
const TENS = ["", "ⲓ", "ⲕ", "ⲗ", "ⲙ", "ⲛ", "ⲝ", "ⲟ", "ⲡ", "ϥ"];
/** A number of 1–99 as the manuscripts write it: letters with a line above. */
export const copticNumeral = (n: number): string => [TENS[Math.floor(n / 10)], ONES[n % 10]].map((c) => (c ? `${c}\u0305` : "")).join("");

/** Where the sun (by day) or the moon (by night) stands: x from 0 to 1 across the sky, y from 0 (horizon) to 1 (top). */
export function skyAt(hour: number, minute = 0): { sun: boolean; x: number; y: number } {
  const t = hour + minute / 60;
  const sun = t >= 6 && t < 18;
  const p = sun ? (t - 6) / 12 : ((t + 6) % 24) / 12;
  return { sun, x: p, y: Math.sin(Math.PI * p) };
}

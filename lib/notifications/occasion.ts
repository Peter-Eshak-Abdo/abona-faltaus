import { getLiturgicalDay, type LiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { egyptToday } from "@/lib/egypt-date";

type Day = Pick<LiturgicalDay, "nameAr" | "isFeast" | "isFastDay" | "fastNameAr" | "season" | "id">;

const WEEKLY_FAST = /صوم (الأربعاء|الجمعة)/;
const seasonFast = (d: Day) => (d.isFastDay && d.fastNameAr && !WEEKLY_FAST.test(d.fastNameAr) ? d.fastNameAr : null);

/** What to announce the evening before `tomorrow`: a feast, or the first day of a fast. Null on ordinary days. */
export function occasionMessage(today: Day, tomorrow: Day): { title: string; body: string } | null {
  if (tomorrow.isFeast && tomorrow.id !== today.id) return { title: `غداً ${tomorrow.nameAr}`, body: "كل سنة وأنت طيب. شوف قداس اليوم وقراءاته." };
  const fast = seasonFast(tomorrow);
  if (fast && fast !== seasonFast(today)) return { title: `غداً ${fast}`, body: "صوم مقبول. شوف قراءات اليوم وصلوات الأجبية." };
  return null;
}

export function tomorrowsOccasion(now: Date = egyptToday()) {
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  return occasionMessage(getLiturgicalDay(now), getLiturgicalDay(next));
}

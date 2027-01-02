"use client";

import { Link } from "@/i18n/navigation";
import { inTime, skyAt, type Period } from "@/lib/design-concepts";
import ConceptBar from "./ConceptBar";
import Cross from "./Cross";
import { useConceptDay } from "./use-concept-day";
import css from "./monastery.module.css";

/** What comes first at each time of the day, and how large. "l": large, "w": wide, "s": small. */
const DAY: Record<Period, readonly (readonly [string, "l" | "w" | "s"])[]> = {
  morning: [["prayer", "l"], ["readings", "w"], ["verse", "w"], ["bible", "s"], ["synaxarium", "s"], ["liturgies", "s"], ["hymns", "s"], ["calendar", "s"], ["chat", "s"]],
  midday: [["preparation", "l"], ["prayer", "w"], ["library", "w"], ["bible", "s"], ["coordinator", "s"], ["forms", "s"], ["exams", "s"], ["studio", "s"], ["chat", "s"]],
  evening: [["prayer", "l"], ["exams", "w"], ["readings", "w"], ["hymns", "s"], ["community", "s"], ["saraha", "s"], ["preparation", "s"], ["bible", "s"], ["library", "s"]],
  night: [["tasbeha", "l"], ["prayer", "w"], ["verse", "w"], ["hymns", "s"], ["bible", "s"], ["synaxarium", "s"], ["articles", "s"], ["chat", "s"], ["settings", "s"]],
};
const LEAD: Record<string, { ar: string; en: string }> = {
  preparation: { ar: "وقت تحضير الدرس. كمّل من آخر حاجة كتبتها.", en: "Time to prepare the lesson. Go on from where you stopped." },
  tasbeha: { ar: "«قوموا يا بني النور لنسبح رب القوات»", en: "The midnight praise, with its odes and doxologies" },
  library: { ar: "صور وأفلام قصيرة وأفكار لدرس الأسبوع", en: "Pictures, short films and ideas for this week's lesson" },
  exams: { ar: "مسابقة للمجموعة على الشاشة أو لوحدك", en: "A quiz for the group on the screen, or alone" },
};

/** The monastery from outside the wall, drawn in flat planes of stone. The light comes from where the sun or the moon stands. */
function Elevation({ hour, minute, period }: { hour: number; minute: number; period: Period }) {
  const sky = skyAt(hour, minute);
  const [x, y] = [120 + sky.x * 960, 345 - sky.y * 210];
  const dome = (cx: number, top: number, r: number) => (
    <g key={cx}>
      <rect x={cx - r} y={top + r} width={2 * r} height={400} fill="var(--wall)" />
      <path d={`M${cx - r - 6} ${top + r}a${r + 6} ${r + 6} 0 0 1 ${2 * r + 12} 0z`} fill="var(--dome)" />
      <path d={`M${cx} ${top - 6}a${r + 6} ${r + 6} 0 0 1 ${r + 6} ${r + 6}h-${r * 0.55}q0-${r * 0.7}-${r * 0.45}-${r + 6}z`} fill="var(--shade)" opacity=".35" />
      <g transform={`translate(${cx} ${top - 26})`} fill="var(--gold)"><Cross size={34} /><rect x="-2" y="12" width="4" height="10" /></g>
      <path d={`M${cx - 10} ${top + r + 62}v-20a10 10 0 0 1 20 0v20z`} fill="var(--door)" />
    </g>
  );
  const palm = (cx: number, h: number) => (
    <g key={cx} stroke="var(--olive)" strokeLinecap="round" fill="none">
      <path d={`M${cx} 420q-6-${h / 2} 4-${h}`} strokeWidth="9" />
      {[-70, -40, -12, 16, 44, 74].map((a) => <path key={a} d={`M${cx + 4} ${420 - h}q${a * 0.55}-${34 - Math.abs(a) * 0.3} ${a} ${Math.abs(a) * 0.35 - 6}`} strokeWidth="8" />)}
    </g>
  );
  return (
    <svg aria-hidden viewBox="0 0 1200 420" preserveAspectRatio="xMidYMax slice" className={css.elevation} data-period={period}>
      <rect width="1200" height="420" fill="var(--sky)" />
      <rect y="210" width="1200" height="210" fill="var(--haze)" />
      {period === "night" && [[90, 60], [210, 130], [330, 40], [470, 100], [610, 50], [760, 120], [880, 45], [1010, 95], [1120, 50]].map(([sx, sy]) => <circle key={sx} cx={sx} cy={sy} r="2.5" fill="#fff" />)}
      <circle cx={x} cy={y} r={sky.sun ? 40 : 30} fill="var(--sun)" />
      {!sky.sun && <circle cx={x + 12} cy={y - 8} r="26" fill="var(--sky)" />}
      <path d="M0 330 180 280 420 335 700 270 960 330 1200 290V420H0z" fill="var(--hill)" />
      {palm(150, 150)}
      {palm(1085, 170)}
      <rect x="300" y="150" width="150" height="270" fill="var(--wall)" />
      <rect x="400" y="150" width="50" height="270" fill="var(--shade)" opacity=".3" />
      <path d="M292 150h166v-22h-22v10h-22v-10h-22v10h-24v-10h-22v10h-22v-10h-32z" fill="var(--wall)" />
      {[185, 245].map((wy) => <path key={wy} d={`M345 ${wy + 26}v-14a9 9 0 0 1 18 0v14z`} fill="var(--door)" />)}
      {dome(560, 170, 44)}
      {dome(672, 128, 60)}
      {dome(790, 170, 44)}
      <rect x="200" y="300" width="800" height="120" fill="var(--front)" />
      <path d="M200 300h800v-14H200z" fill="var(--dome)" />
      <path d="M560 420v-62a40 40 0 0 1 80 0v62z" fill="var(--door)" transform="translate(72 0)" />
      {[270, 350, 430, 510, 850, 930].map((ax) => <path key={ax} d={`M${ax - 15} 385v-32a15 15 0 0 1 30 0v32z`} fill="var(--shade)" opacity=".4" />)}
      <path d="M0 420v-26q150-22 300 0t300-4 300 6 300-8v32z" fill="var(--sand)" />
    </svg>
  );
}

export default function Monastery() {
  const day = useConceptDay();
  const { ar, say, prayer, coptic, verse, period } = day;
  const sections = Object.fromEntries(day.sections.map((s) => [s.key, s]));
  const tile = (key: string, size: "l" | "w" | "s") => {
    const look = { className: css.tile, "data-size": size, "data-key": key };
    if (key === "prayer")
      return (
        <Link key={key} href="/agpeya" {...look}>
          <strong>{ar ? `صلاة ${prayer.name}` : prayer.name}</strong>
          <span>{prayer.nextName} {inTime(prayer.minutes, ar)}</span>
          {size === "l" && (
            <span className={css.sundial} aria-hidden>
              {day.hours.map((h, i) => <i key={h.id} data-now={i === prayer.index} />)}
            </span>
          )}
        </Link>
      );
    if (key === "readings")
      return (
        <Link key={key} href="/readings" {...look}>
          <strong>{ar ? "قراءات اليوم" : "Today's readings"}</strong>
          {day.readings.filter((_, i, all) => i >= all.length - (size === "s" ? 1 : 2) || i < 2).slice(0, 4).map((r) => <span key={r.name} className={css.row}><span>{r.name}</span><span>{r.ref}</span></span>)}
        </Link>
      );
    if (key === "verse")
      return (
        <Link key={key} href="/daily-verse" {...look}>
          <q>{verse?.main.text}</q>
          <span>{verse?.main.ref}</span>
        </Link>
      );
    const s = key === "settings" ? { href: "/settings", name: ar ? "الإعدادات" : "Settings", icon: sections.calendar!.icon } : sections[key]!;
    const Icon = s.icon;
    return (
      <Link key={key} href={s.href} {...look}>
        <Icon aria-hidden />
        <strong>{s.name}</strong>
        {size !== "s" && LEAD[key] && <span>{say(LEAD[key])}</span>}
      </Link>
    );
  };
  return (
    <div className={css.court} data-period={period}>
      <ConceptBar id="3" day={day} />
      <div className={css.hero}>
        <Elevation hour={day.hour} minute={day.minute} period={period} />
        <div className={css.stone}>
          <p className={css.name}>{ar ? "أبونا فلتاؤس" : "Abouna Faltaous"}</p>
          <p>{ar ? coptic.formattedAr : coptic.formattedEn}</p>
          <p>{day.season}</p>
        </div>
      </div>
      <div className={css.bento}>{DAY[period].map(([key, size]) => tile(key, size))}</div>
    </div>
  );
}

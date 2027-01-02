"use client";

import { Link } from "@/i18n/navigation";
import { inTime } from "@/lib/design-concepts";
import ConceptBar from "./ConceptBar";
import Cross from "./Cross";
import { useConceptDay } from "./use-concept-day";
import css from "./mihrab.module.css";

/** The colour of each hour's window: first light, morning gold, noon, the ninth hour, sunset, dusk, midnight. */
const LIGHTS = ["#f08a7c", "#f6c04d", "#fff0b8", "#f39a3c", "#d8324f", "#8a5be0", "#3f74ff"];
const GLASS = ["#1e3fa8", "#2f62d9", "#a81e3c", "#d23b56", "#e7a93a", "#f4cf6b", "#1e7a5f", "#2aa37c", "#5b2f9e", "#16308a"];

/** The panes around the cross: rings of glass, always the same ones. `at` says when in the day each of them fills with light. */
const PANES = (() => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rings = [66, 118, 178, 246, 322, 410, 520, 660];
  const counts = [8, 12, 16, 20, 22, 26, 28];
  const point = (r: number, a: number) => `${(300 + r * Math.cos(a)).toFixed(1)} ${(318 + r * Math.sin(a)).toFixed(1)}`;
  return counts.flatMap((n, ring) => {
    const edges = Array.from({ length: n }, (_, i) => ((i + (ring % 2) / 2 + (random() - 0.5) * 0.35) / n) * 2 * Math.PI);
    return edges.map((a, i) => {
      const b = (edges[i + 1] ?? edges[0]! + 2 * Math.PI) as number;
      const [r, R] = [rings[ring]!, rings[ring + 1]!];
      return {
        d: `M${point(r, a)}L${point(R, a)}A${R} ${R} 0 0 1 ${point(R, b)}L${point(r, b)}A${r} ${r} 0 0 0 ${point(r, a)}z`,
        colour: GLASS[(ring * 3 + i * (ring % 2 ? 3 : 7) + Math.floor(random() * 3)) % GLASS.length]!,
        at: random(),
      };
    });
  });
})();

function Window({ lit, glow }: { lit: number; glow: string }) {
  return (
    <svg aria-hidden viewBox="0 0 600 760" preserveAspectRatio="xMidYMin slice" className={css.glass}>
      <defs>
        <radialGradient id="mihrab-sun" cx="50%" cy="42%" r="60%">
          <stop stopColor="#fff8dc" stopOpacity=".85" />
          <stop offset=".35" stopColor={glow} stopOpacity=".4" />
          <stop offset="1" stopColor={glow} stopOpacity="0" />
        </radialGradient>
      </defs>
      {PANES.map((p) => (
        <path key={p.d} d={p.d} fill={p.colour} stroke="#050818" strokeWidth="5" strokeLinejoin="round" style={{ opacity: p.at <= lit ? 1 : 0.34 }} className={css.pane} />
      ))}
      <rect width="600" height="760" fill="url(#mihrab-sun)" className={css.sun} />
      <circle cx="300" cy="318" r="66" fill={glow} stroke="#050818" strokeWidth="6" />
      <g transform="translate(300 318)" fill="#14080c"><Cross size={104} /></g>
    </svg>
  );
}

export default function Mihrab() {
  const day = useConceptDay();
  const { ar, prayer, coptic, verse } = day;
  const glow = LIGHTS[prayer.index]!;
  const dock = ["agpeya", "bible", "readings", "hymns", "tasbeha", "liturgies", "synaxarium", "library", "chat"].map((k) => day.sections.find((s) => s.key === k)!);
  return (
    <div className={css.church} style={{ "--glow": glow } as React.CSSProperties}>
      <ConceptBar id="2" day={day} />
      <div className={css.nave}>
        <section className={css.niche}>
          <Window lit={(prayer.index + 1) / 7} glow={glow} />
          <div className={css.hero}>
            <p className={css.date}>{ar ? coptic.formattedAr : coptic.formattedEn}</p>
            <h2 className={css.hour}>{ar ? `صلاة ${prayer.name}` : prayer.name}</h2>
            <p className={css.next}>{ar ? `${prayer.nextName} ${inTime(prayer.minutes, true)}` : `${prayer.nextName} ${inTime(prayer.minutes, false)}`}</p>
            <Link href="/agpeya" className={css.pray}>{ar ? "ابدأ الصلاة" : "Begin the prayer"}</Link>
          </div>
        </section>

        <nav aria-label={ar ? "ساعات الأجبية" : "Hours of the Agpeya"} className={css.hours}>
          {day.hours.map((h, i) => (
            <Link key={h.id} href="/agpeya" aria-current={i === prayer.index ? "time" : undefined} className={css.lancet} data-lit={i <= prayer.index} style={{ "--light": LIGHTS[i] } as React.CSSProperties}>
              <svg aria-hidden viewBox="0 0 60 104">
                <path d="M3 101V32C3 14 18 6 30 2 42 6 57 14 57 32V101z" className={css.light} />
                <path d="M3 60H57M30 2V101M3 82H57M3 38H57" className={css.lead} />
                <circle cx="30" cy="38" r="13" className={css.boss} />
                <g transform="translate(30 38)" className={css.mark}><Cross size={21} /></g>
                <path d="M3 101V32C3 14 18 6 30 2 42 6 57 14 57 32V101z" className={css.frame} />
              </svg>
              <span>{h.name}</span>
            </Link>
          ))}
        </nav>

        <section className={css.readings}>
          <h2>{ar ? "قطمارس اليوم" : "Today's Katameros"}</h2>
          <p className={css.season}>{day.season}</p>
          <dl>
            {day.readings.map((r) => (
              <div key={r.name}><dt>{r.name}</dt><dd>{r.ref}</dd></div>
            ))}
          </dl>
          <Link href="/readings" className={css.more}>{ar ? "افتح القراءات" : "Open the readings"}</Link>
        </section>

        <section className={css.verse}>
          <blockquote>{verse?.main.text}</blockquote>
          {verse?.coptic && <p lang="cop" dir="ltr" className={css.coptic}>{verse.coptic.text}</p>}
          <Link href="/daily-verse" className={css.more}>{verse?.main.ref ?? (ar ? "آية اليوم" : "Verse of the day")}</Link>
        </section>
      </div>

      <nav aria-label={ar ? "الأقسام" : "Sections"} className={css.dock} data-bottom-bar>
        {dock.map(({ key, href, name, icon: Icon }) => (
          <Link key={key} href={href} className={css.tool}><Icon aria-hidden /><span>{name}</span></Link>
        ))}
      </nav>
    </div>
  );
}

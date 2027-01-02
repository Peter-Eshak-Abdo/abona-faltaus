"use client";

import { useId } from "react";
import { Link } from "@/i18n/navigation";
import { copticNumeral, inTime } from "@/lib/design-concepts";
import ConceptBar from "./ConceptBar";
import Cross from "./Cross";
import { useConceptDay } from "./use-concept-day";
import css from "./manuscript.module.css";

/** Two cords twisted together, one over the other in turn: the border of Coptic headpieces and bindings. */
function Braid({ className }: { className?: string }) {
  const id = useId();
  const a = "M0 5C10 5 10 19 20 19";
  const b = "M0 19C10 19 10 5 20 5";
  const cord = (d: string, dx = 0) => (
    <g transform={`translate(${dx})`}>
      <path d={d} stroke="var(--ink)" strokeWidth="9" />
      <path d={d} stroke="var(--gold)" strokeWidth="6" />
      <path d={d} stroke="var(--rubric)" strokeWidth="1.5" />
    </g>
  );
  return (
    <svg aria-hidden className={className} width="100%" height="24">
      <defs>
        <pattern id={id} width="40" height="24" patternUnits="userSpaceOnUse">
          <g fill="none">
            {cord(a)}
            {cord(b)}
            {cord(b, 20)}
            {cord(a, 20)}
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="24" fill={`url(#${id})`} />
    </svg>
  );
}

/** The first letter of the Coptic text, painted large in its frame with a tail of leaves, as the scribes did. */
function Initial({ letter }: { letter: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 190" className={css.initial}>
      <rect x="6" y="6" width="108" height="118" fill="var(--blue)" stroke="var(--gold)" strokeWidth="5" />
      <rect x="14" y="14" width="92" height="102" fill="var(--rubric)" stroke="var(--gold)" strokeWidth="1.5" />
      {[[26, 26], [94, 26], [26, 104], [94, 104]].map(([x, y]) => (
        <g key={`${x}${y}`} transform={`translate(${x} ${y})`} fill="var(--gold)"><Cross size={18} /></g>
      ))}
      <text x="60" y="92" textAnchor="middle" fontSize="84" fill="var(--leaf)" stroke="var(--ink)" strokeWidth="1" className={css.letter}>{letter}</text>
      <path d="M20 124c-10 20 14 22 8 40s-18 12-14 2" fill="none" stroke="var(--gold)" strokeWidth="4" strokeLinecap="round" />
      <path d="M26 138q16-8 18 6-14 6-18-6zM26 156q-18-2-16 10 14 4 16-10z" fill="var(--rubric)" />
    </svg>
  );
}

export default function Manuscript() {
  const day = useConceptDay();
  const { ar, verse, prayer, coptic } = day;
  const copticText = verse?.coptic?.text ?? "";
  const first = [...copticText][0] ?? "ⲁ";
  const rest = copticText.slice(first.length).replace(/^\u0300|^\u0305/, "");
  return (
    <div className={css.desk}>
      <ConceptBar id="1" day={day} />
      <div className={css.book}>
        <section className={css.leaf}>
          <Braid className={css.braid} />
          <div className={css.headpiece}>
            <svg aria-hidden viewBox="-50 -50 100 100" className={css.cross}><Cross /></svg>
            <div>
              <p className={css.name}>{ar ? "أبونا فلتاؤس السرياني" : "Abouna Faltaous"}</p>
              <p className={css.date}>{ar ? coptic.formattedAr : coptic.formattedEn} <span lang="cop" className={css.copticSmall}>{coptic.monthNameCop}</span></p>
            </div>
            <svg aria-hidden viewBox="-50 -50 100 100" className={css.cross}><Cross /></svg>
          </div>
          <Braid className={css.braid} />
          <p className={css.season}>{day.season}</p>

          <div className={css.verse}>
            <blockquote dir={ar ? "rtl" : "ltr"} className={css.main}>
              {verse ? verse.main.text : <span className={css.wait} />}
            </blockquote>
            <blockquote dir="ltr" lang="cop" className={css.coptic}>
              <Initial letter={first.toUpperCase()} />
              {rest}
            </blockquote>
          </div>
          <p className={css.ref}><Link href="/daily-verse">{verse?.main.ref ?? " "}</Link></p>
          {day.quote && (
            <figure className={css.saying}>
              <svg aria-hidden viewBox="0 0 300 40"><path d="M0 20h112M188 20h112" /><g transform="translate(150 20)"><Cross size={38} /></g><circle cx="120" cy="20" r="4" /><circle cx="180" cy="20" r="4" /></svg>
              <blockquote>{day.quote.quote}</blockquote>
              <figcaption>{day.quote.author}</figcaption>
            </figure>
          )}
          <span lang="cop" className={css.folio}>{copticNumeral(coptic.day)}</span>
        </section>

        <section className={css.leaf}>
          <h2 className={css.rubric}>{ar ? "تُصلّى الآن" : "Prayed now"}</h2>
          <Link href="/agpeya" className={css.hour}>
            <span className={css.hourName}>{ar ? `صلاة ${prayer.name}` : prayer.name}</span>
            <span>{ar ? `وبعدها ${prayer.nextName} ${inTime(prayer.minutes, true)}` : `Then ${prayer.nextName} ${inTime(prayer.minutes, false)}`}</span>
          </Link>

          <h2 className={css.rubric}>{ar ? "يُقرأ اليوم" : "Read today"}</h2>
          <Link href="/readings" className={css.readings}>
            {day.readings.map((r) => (
              <span key={r.name} className={css.line}><span>{r.name}</span><span className={css.dots} /><span>{r.ref}</span></span>
            ))}
            {!day.readings.length && <span>{ar ? "قراءات القطمارس" : "The Katameros readings"}</span>}
          </Link>

          <h2 className={css.rubric}>{ar ? "فهرس الكتاب" : "Index"}</h2>
          <ol className={css.index}>
            {day.sections.map((s, i) => (
              <li key={s.key}>
                <Link href={s.href} className={css.line}><span>{s.name}</span><span className={css.dots} /><span lang="cop" className={css.number}>{copticNumeral(i + 1)}</span></Link>
              </li>
            ))}
          </ol>
          <span lang="cop" className={css.folio}>{copticNumeral(coptic.day + 1)}</span>
        </section>
      </div>
    </div>
  );
}

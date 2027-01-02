"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import BackButton from "@/components/navigation/BackButton";
import SiteMenu from "@/components/shell/SiteMenu";
import { CONCEPTS, PERIODS, type ConceptId, type Period } from "@/lib/design-concepts";
import type { ConceptDay } from "./use-concept-day";
import css from "./bar.module.css";

/** Above each idea, outside its design: back to the comparison, the other two, and the time of day to try. */
export default function ConceptBar({ id, day }: { id: ConceptId; day: ConceptDay }) {
  const t = useTranslations("Concepts");
  return (
    <header data-page-header className={css.bar}>
      <div className={css.row}>
        <BackButton fallbackUrl="/design-concepts" toParent />
        <h1 className={css.title}>{day.say(CONCEPTS.find((c) => c.id === id)!.name)}</h1>
        <nav aria-label={t("others")} className={css.pills}>
          {CONCEPTS.map((c) => (
            <Link key={c.id} href={`/design-concepts/${c.id}`} replace aria-current={c.id === id ? "page" : undefined} aria-label={day.say(c.name)} className={css.pill}>
              {c.id}
            </Link>
          ))}
        </nav>
        <SiteMenu />
      </div>
      <div role="group" aria-label={t("time")} className={css.times}>
        <button type="button" aria-pressed={day.picked === null} onClick={() => day.setHour(null)} className={css.pill}>{t("now")}</button>
        {(Object.keys(PERIODS) as Period[]).map((p) => (
          <button key={p} type="button" aria-pressed={day.picked === PERIODS[p].hour} onClick={() => day.setHour(PERIODS[p].hour)} className={css.pill}>{day.say(PERIODS[p].name)}</button>
        ))}
      </div>
    </header>
  );
}

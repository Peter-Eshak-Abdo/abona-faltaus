"use client";

import { useLocale, useTranslations } from "next-intl";
import { labelFor } from "@/lib/labels";
import { CANONICAL_COPTIC_RULES } from "@/lib/orthodox-prompts";

/** What the colours, features and symbols of a Coptic icon mean. */
export default function IconPrinciples() {
  const tx = useTranslations("Icons");
  const locale = useLocale();
  const list = (items: { term: string; meaning: string }[]) => (
    <dl className="space-y-2 text-sm leading-relaxed">
      {items.map((i) => (
        <div key={i.term}>
          <dt className="inline font-bold">{labelFor(i.term, locale)}: </dt>
          <dd className="inline text-muted-foreground">{labelFor(i.meaning, locale)}</dd>
        </div>
      ))}
    </dl>
  );
  return (
    <details className="rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
      <summary className="font-heading min-h-14 cursor-pointer p-4 text-lg font-bold">{tx("aboutTheCopticIcon")}</summary>
      <div className="grid gap-6 p-4 pt-0 md:grid-cols-2">
        <section>
          <h3 className="mb-3 font-bold text-primary-readable">{tx("rule1")}</h3>
          <ul className="space-y-2 text-sm">
            {CANONICAL_COPTIC_RULES.colors.map((c) => (
              <li key={c.name} className="flex items-start gap-3 leading-relaxed">
                {/* The colour itself is the content here. */}
                <span aria-hidden className="mt-0.5 size-5 shrink-0 rounded-full border border-border" style={{ backgroundColor: c.hex }} />
                <span>
                  <strong>{labelFor(c.name, locale)}:</strong> <span className="text-muted-foreground">{labelFor(c.meaning, locale)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
        <div className="space-y-6">
          <section>
            <h3 className="mb-3 font-bold text-primary-readable">{tx("rule2")}</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">{tx("rule2Text")}</p>
          </section>
          <section>
            <h3 className="mb-3 font-bold text-primary-readable">{tx("rule3")}</h3>
            {list(CANONICAL_COPTIC_RULES.facialFeatures.map((f) => ({ term: f.feature, meaning: f.meaning })))}
          </section>
          <section>
            <h3 className="mb-3 font-bold text-primary-readable">{tx("rule4")}</h3>
            {list(CANONICAL_COPTIC_RULES.symbols.map((s) => ({ term: s.symbol, meaning: s.meaning })))}
          </section>
        </div>
      </div>
    </details>
  );
}

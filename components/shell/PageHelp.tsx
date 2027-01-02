"use client";

import { useTranslations } from "next-intl";
import { CircleHelp, ChevronDown } from "lucide-react";
import { useStoredState } from "@/lib/use-stored-state";

const PARSE = (raw: string) => raw === "true";

/** "How to use this page": open on the first visit, closed for good once the reader closes it. */
export default function PageHelp({ id, steps }: { id: string; steps: readonly string[] }) {
  const t = useTranslations("Shell");
  const [closed, setClosed] = useStoredState<boolean>(`help_closed_${id}`, false, { parse: PARSE });
  return (
    <section className="rounded-2xl border border-border bg-card text-card-foreground print:hidden" data-testid="page-help">
      <h2>
        <button type="button" aria-expanded={!closed} aria-controls={`help-${id}`} onClick={() => setClosed(!closed)} className="flex min-h-12 w-full items-center gap-2 rounded-2xl px-4 text-start font-bold hover:bg-muted">
          <CircleHelp aria-hidden className="size-5 text-primary-readable" />
          <span className="flex-1">{t("howTo")}</span>
          <ChevronDown aria-hidden className={`size-5 transition-transform ${closed ? "" : "rotate-180"}`} />
        </button>
      </h2>
      <ol id={`help-${id}`} hidden={closed} className="list-decimal space-y-1.5 px-4 pb-4 ps-10 text-sm leading-relaxed marker:font-bold marker:text-primary">
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </section>
  );
}

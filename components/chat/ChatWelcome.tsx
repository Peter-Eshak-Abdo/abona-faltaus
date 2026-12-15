"use client";

import { useLocale, useTranslations } from "next-intl";
import { PersonaIcon } from "@/components/chat/PersonaSelector";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { labelFor } from "@/lib/labels";
import { getSubBotById, type SubBotPersona } from "@/lib/orthodox-subbots";

/** The general assistant offers these specialties as the categories of its starter questions. */
const STARTER_BOTS = ["general-abona", "bible-interpreter", "dogmatics-theology", "liturgical-rites", "church-history-patristics", "coptic-language-tutor"];

/** The empty conversation: who answers, and questions to start with, grouped by subject. */
export default function ChatWelcome({ persona, signedOut, onAsk }: { persona: SubBotPersona; signedOut: boolean; onAsk: (question: string, bot: SubBotPersona) => void }) {
  const t = useTranslations("Chat");
  const locale = useLocale();
  const general = persona.id === STARTER_BOTS[0];
  const groups = general ? STARTER_BOTS.map(getSubBotById) : [persona];

  return (
    <div className="m-auto w-full max-w-3xl space-y-5 py-2 text-center sm:py-6">
      <div className="space-y-2">
        <span className="mx-auto grid size-16 place-items-center rounded-full border border-primary/30 bg-primary/10 text-primary-readable">
          <PersonaIcon bot={persona} className="size-8" />
        </span>
        <h2 className="font-heading text-xl font-bold sm:text-2xl">{labelFor(persona.name, locale)}</h2>
        <p className="text-sm font-bold text-primary-readable">{labelFor(persona.title, locale)}</p>
        {locale === "ar" && <p className="mx-auto max-w-lg text-sm leading-relaxed text-muted-foreground">{persona.description}</p>}
      </div>

      {signedOut && (
        <div className="mx-auto flex max-w-lg flex-col items-center gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-4">
          <p className="text-sm font-bold leading-relaxed">{t("signInIntro")}</p>
          <Button asChild>
            <Link href="/auth/signin">{t("signIn")}</Link>
          </Button>
        </div>
      )}

      <section aria-label={t("starters")} className={general ? "grid gap-3 text-start sm:grid-cols-2" : "mx-auto max-w-lg text-start"}>
        {groups.map((bot) => (
          <div key={bot.id} className="rounded-2xl border border-border bg-card p-3 shadow-sm">
            {general && (
              <h3 className="mb-1 flex items-center gap-2 px-2 text-sm font-bold text-primary-readable">
                <PersonaIcon bot={bot} className="size-4" /> {labelFor(bot.name, locale)}
              </h3>
            )}
            {bot.defaultSuggestions.slice(0, general ? 2 : undefined).map((q) => {
              const text = labelFor(q, locale);
              return (
                <button key={q} type="button" onClick={() => onAsk(text, bot)} className="flex min-h-11 w-full items-center rounded-xl px-2 py-2 text-start text-sm leading-relaxed transition-colors hover:bg-muted">
                  {text}
                </button>
              );
            })}
          </div>
        ))}
      </section>
    </div>
  );
}

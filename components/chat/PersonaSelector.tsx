"use client";

import { useLocale, useTranslations } from "next-intl";
import { BookOpen, Check, ChevronDown, Cross, Flame, GraduationCap, History, Music, Shield, Sparkles, Swords, type LucideIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { labelFor } from "@/lib/labels";
import { getSubBotById, ORTHODOX_SUB_BOTS, type SubBotPersona } from "@/lib/orthodox-subbots";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = { Cross, BookOpen, Flame, Shield, Swords, History, Sparkles, Music, GraduationCap };

export function PersonaIcon({ bot, className }: { bot: SubBotPersona; className?: string }) {
  const Icon = ICONS[bot.iconName] ?? Sparkles;
  return <Icon aria-hidden className={cn("size-5 shrink-0", className)} />;
}

/** The assistant's specialty (Bible, dogma, rites…), as a pill that opens the list. */
export default function PersonaSelector({ selectedBotId, onSelectBot }: { selectedBotId: string; onSelectBot: (bot: SubBotPersona) => void }) {
  const tx = useTranslations("Misc");
  const locale = useLocale();
  const current = getSubBotById(selectedBotId);

  return (
    <DropdownMenu dir={locale === "ar" ? "rtl" : "ltr"}>
      <DropdownMenuTrigger
        title={tx("chooseTheAssistantSSpecialty")}
        className="flex min-h-11 min-w-0 items-center gap-2 rounded-full bg-muted px-3 text-sm font-bold text-foreground transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <PersonaIcon bot={current} className="text-primary-readable" />
        <span className="truncate">{labelFor(current.name, locale)}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[min(70vh,var(--radix-dropdown-menu-content-available-height))] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border-border bg-popover p-2 text-popover-foreground">
        <DropdownMenuLabel className="text-muted-foreground">{tx("orthodoxAssistantSpecialties")}</DropdownMenuLabel>
        {ORTHODOX_SUB_BOTS.map((bot) => {
          const selected = bot.id === selectedBotId;
          return (
            <DropdownMenuItem
              key={bot.id}
              onClick={() => onSelectBot(bot)}
              aria-current={selected || undefined}
              className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-xl p-2 text-start focus:bg-muted focus:text-foreground", selected && "bg-primary/10")}
            >
              <PersonaIcon bot={bot} className="text-primary-readable" />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{labelFor(bot.name, locale)}</span>
                <span className="block text-xs text-muted-foreground">{labelFor(bot.title, locale)}</span>
              </span>
              {selected && <Check aria-hidden className="size-4 shrink-0 text-primary-readable" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

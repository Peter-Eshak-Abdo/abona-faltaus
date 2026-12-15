"use client";
import { labelFor } from "@/lib/labels";
import { useLocale, useTranslations } from "next-intl";

import React from "react";
import { ORTHODOX_SUB_BOTS, SubBotPersona } from "@/lib/orthodox-subbots";
import {
  BookOpen,
  Flame,
  Shield,
  Swords,
  History,
  Sparkles,
  Music,
  GraduationCap,
  Cross,
  ChevronDown,
  Check
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const ICON_MAP: Record<string, React.ReactNode> = {
  Cross: <Cross size={18} />,
  BookOpen: <BookOpen size={18} />,
  Flame: <Flame size={18} />,
  Shield: <Shield size={18} />,
  Swords: <Swords size={18} />,
  History: <History size={18} />,
  Sparkles: <Sparkles size={18} />,
  Music: <Music size={18} />,
  GraduationCap: <GraduationCap size={18} />
};

interface PersonaSelectorProps {
  selectedBotId: string;
  onSelectBot: (bot: SubBotPersona) => void;
  compact?: boolean;
}

export default function PersonaSelector({
  selectedBotId,
  onSelectBot,
  compact = false
}: PersonaSelectorProps) {
  const tx = useTranslations("Misc");
  const locale = useLocale();
  const currentBot = ORTHODOX_SUB_BOTS.find((b) => b.id === selectedBotId) || ORTHODOX_SUB_BOTS[0];

  return (
    <DropdownMenu dir={locale === "ar" ? "rtl" : "ltr"}>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            "flex items-center gap-2 px-2 py-2 rounded-full border transition-all cursor-pointer select-none text-right",
            "bg-white/90 dark:bg-zinc-900/90 hover:bg-amber-50 dark:hover:bg-zinc-800 border-amber-300/40 shadow-xs group"
          )}
          title={tx("chooseTheAssistantSSpecialty")}
        >
          <span className="p-2 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200">
            {ICON_MAP[currentBot.iconName] || <Sparkles size={16} />}
          </span>
          <div className="flex flex-col text-right">
            <div className="flex items-center gap-2">
              <span className="text-xs md:text-sm font-bold text-stone-900 dark:text-stone-100">
                {labelFor(currentBot.name, locale)}
              </span>
              <ChevronDown size={14} className="text-stone-400 group-hover:text-amber-700 transition-transform duration-200" />
            </div>
            {!compact && (
              <span className="text-[10px] text-stone-500 line-clamp-1 max-w-[140px] md:max-w-[200px]">
                {labelFor(currentBot.title, locale)}
              </span>
            )}
          </div>
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-64 md:w-72 max-h-[75vh] overflow-y-auto p-2 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md rounded-2xl border-amber-200/50 shadow-xl"
      >
        <div className="px-2 py-2 text-xs font-bold text-amber-900 dark:text-amber-300 border-b border-amber-100 dark:border-zinc-800 mb-4 flex items-center justify-between">
          <span>{tx("orthodoxAssistantSpecialties")}</span>
          <span className="text-[10px] text-stone-400">{tx("n8SpecialtiesGeneral")}</span>
        </div>

        {ORTHODOX_SUB_BOTS.map((bot) => {
          const isSelected = bot.id === selectedBotId;
          return (
            <DropdownMenuItem
              key={bot.id}
              onClick={() => onSelectBot(bot)}
              className={cn(
                "flex items-start gap-2 p-2 rounded-xl cursor-pointer transition-colors text-right mb-4",
                isSelected
                  ? "bg-amber-50 dark:bg-amber-950/60 border border-amber-300/40"
                  : "hover:bg-stone-100 dark:hover:bg-zinc-800"
              )}
            >
              <div
                className={cn(
                  "p-2 rounded-xl shrink-0 mt-2",
                  bot.badgeBg
                )}
              >
                {ICON_MAP[bot.iconName] || <Sparkles size={16} />}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs md:text-sm font-bold text-stone-900 dark:text-stone-100">
                    {labelFor(bot.name, locale)}
                  </h4>
                  {isSelected && <Check size={15} className="text-amber-700 dark:text-amber-400 shrink-0" />}
                </div>
                <p className="text-[11px] text-amber-800/80 dark:text-amber-400 font-medium">
                  {labelFor(bot.title, locale)}
                </p>
                <p className="text-[10px] text-stone-500 dark:text-stone-400 mt-2 line-clamp-2 leading-tight">
                  {locale === "ar" && bot.description}
                </p>
              </div>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

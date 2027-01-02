"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy, Sparkles } from "lucide-react";
import StyleBadge from "@/components/servants/StyleBadge";
import { Button } from "@/components/ui/button";
import type { Two } from "@/lib/servant-library";
import { STYLE_INFO, type Prompt } from "@/lib/servant-prompts";
import { copyText } from "@/lib/share";
import { toast } from "@/lib/toast";

export const GEMINI = "https://gemini.google.com/app";

/** One style: what it looks like, when to use it, and its prompt, one press away from Gemini. */
export default function PromptCard({ prompt, say }: { prompt: Prompt; say: (x: Two) => string }) {
  const t = useTranslations("Library");
  const [copied, setCopied] = useState(false);
  const info = STYLE_INFO[prompt.style];
  const copy = async (quiet = false) => {
    const ok = await copyText(prompt.en);
    setCopied(ok);
    if (!ok) toast.error(t("copyFailed"));
    else if (!quiet) toast.success(t("copied"));
  };
  return (
    <li data-testid="prompt" data-style={prompt.style} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
      <StyleBadge style={prompt.style} />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <h3 className="flex items-baseline justify-between gap-2 font-bold">
          {say(info.name)} <span dir="ltr" className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground">{prompt.size}</span>
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{say(info.when)}</p>
        <details className="rounded-xl bg-muted/50 px-3 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center font-bold">{t("readPrompt")}</summary>
          <p className="pb-2 leading-relaxed">{prompt.ar}</p>
          <p dir="ltr" lang="en" className="whitespace-pre-line break-words pb-3 text-left leading-relaxed text-muted-foreground" data-testid="prompt-text">{prompt.en}</p>
        </details>
        <div className="mt-auto flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="min-h-11 flex-1" onClick={() => void copy()}>{copied ? <Check aria-hidden /> : <Copy aria-hidden />} {t("copy")}</Button>
          <Button asChild className="min-h-11 flex-1">
            <a href={GEMINI} target="_blank" rel="noopener noreferrer" onClick={() => void copy(true)}><Sparkles aria-hidden /> {t("openGemini")}<span className="sr-only"> {t("newTab")}</span></a>
          </Button>
        </div>
      </div>
    </li>
  );
}

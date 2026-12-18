"use client";

import { memo, useState } from "react";
import { useTranslations } from "next-intl";
import { BookOpen, Check, Copy, RotateCcw } from "lucide-react";
import { toast } from "@/lib/toast";
import TtsControls from "@/components/audio/TtsControls";
import { PersonaIcon } from "@/components/chat/PersonaSelector";
import type { SubBotPersona } from "@/lib/orthodox-subbots";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { copyText } from "@/lib/share";

export interface ChatSource {
  n: number;
  author: string;
  work: string;
  ref?: string;
  category: string;
}

export interface ChatMessageData {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
  /** Row id in `messages`, once saved. */
  dbId?: string;
}

function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(sanitizeHtml(html).replace(/<br\s*\/?>|<\/(p|li|h\d|blockquote|div)>/gi, "$&\n"), "text/html");
  return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

const ACTION = "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-sm font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

export function TypingDots() {
  return (
    <span aria-hidden data-typing className="inline-flex items-center gap-1 px-1 py-2">
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="size-2 rounded-full bg-primary motion-safe:animate-bounce" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}

/** One turn: the question in a bubble, the answer as text with its sources and actions. */
function ChatMessage({ message, persona, streaming, onRegenerate }: { message: ChatMessageData; persona: SubBotPersona; streaming: boolean; onRegenerate?: () => void }) {
  const t = useTranslations("Chat");
  const [copied, setCopied] = useState(false);

  if (message.role === "user") {
    return (
      <p dir="auto" className="ms-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-ee-md bg-primary px-4 py-2.5 font-medium leading-relaxed text-primary-foreground shadow-sm">
        {message.content}
      </p>
    );
  }

  const copy = async () => {
    if (!(await copyText(htmlToText(message.content)))) {
      toast.error(t("copyFailed"));
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex gap-3">
      <span className="hidden size-9 shrink-0 place-items-center rounded-full border border-primary/30 bg-primary/10 text-primary-readable sm:grid">
        <PersonaIcon bot={persona} className="size-4" />
      </span>
      <div className="min-w-0 max-w-full flex-1 rounded-2xl rounded-ss-md border border-border bg-card px-4 py-3 text-card-foreground shadow-sm">
        {message.content && <div dir="auto" className="chat-answer" dangerouslySetInnerHTML={{ __html: sanitizeHtml(message.content) }} />}
        {streaming && <TypingDots />}
        {message.sources && message.sources.length > 0 && (
          <details className="mt-3 rounded-xl border border-border bg-muted px-3 text-sm" data-testid="chat-sources">
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold">
              <BookOpen aria-hidden className="size-4 text-primary-readable" /> {t("sources", { count: message.sources.length })}
            </summary>
            <ol className="space-y-2 pb-3">
              {message.sources.map((s) => (
                <li key={s.n} className="leading-relaxed">
                  <span className="font-bold text-primary-readable">{t("sourceN", { n: s.n })}</span> {s.author} — {s.work}
                  {s.ref ? ` (${s.ref})` : ""}
                </li>
              ))}
            </ol>
          </details>
        )}
        {message.content && !streaming && (
          <div className="mt-2 flex flex-wrap items-start gap-1 border-t border-border pt-2">
            <button type="button" onClick={() => void copy()} aria-label={t("copyAnswer")} className={ACTION}>
              {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
              <span className="hidden sm:inline">{copied ? t("copied") : t("copy")}</span>
            </button>
            {onRegenerate && (
              <button type="button" onClick={onRegenerate} aria-label={t("regenerate")} className={ACTION}>
                <RotateCcw aria-hidden className="size-4" />
                <span className="hidden sm:inline">{t("regenerate")}</span>
              </button>
            )}
            <TtsControls compact personal id={`chat:${message.id}`} text={htmlToText(message.content)} />
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(ChatMessage);

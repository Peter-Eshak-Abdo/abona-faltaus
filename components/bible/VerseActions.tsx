"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { BetweenHorizontalStart, BookOpenText, CalendarPlus, Copy, Headphones, Heart, Highlighter, ImageDown, Languages, MessageCircleQuestion, Share2, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { useRouter } from "@/i18n/navigation";
import { HIGHLIGHT_COLOURS, type HighlightColour } from "@/lib/bible-look";
import { copyWithToast, shareOrCopy } from "@/lib/share";

/** What can be done with the selected verses; rises from the bottom edge, under the thumb. */
export default function VerseActions({
  citation,
  text,
  onClose,
  onFavourite,
  isFavourite,
  onListen,
  onMeeting,
  onTranslate,
  onPicture,
  onHighlight,
  onFill,
}: {
  citation: string;
  /** Verses with their numbers, without the citation. */
  text: string;
  onClose: () => void;
  onFavourite: () => void;
  isFavourite: boolean;
  onListen: () => void;
  onMeeting: () => void;
  onTranslate: () => void;
  onPicture: () => void;
  onHighlight: (colour: HighlightColour | null) => void;
  /** Chooses the verses between the chosen ones; absent when there are none. */
  onFill?: () => void;
}) {
  const [colours, setColours] = useState(false);
  const t = useTranslations("Bible");
  const tx = useTranslations("BibleUi");
  const router = useRouter();
  const quoted = `${text}\n(${citation})`;

  const addToNotes = () => {
    try {
      const draft = localStorage.getItem("prep_draft_content");
      const entry = `📌 **${tx("bibleReference")}**\n${quoted}`;
      localStorage.setItem("prep_draft_content", draft ? `${draft}\n\n${entry}` : entry);
      toast.success(t("prepSuccess"));
      onClose();
    } catch {
      toast.error(t("prepError"));
    }
  };
  const share = async () => {
    if ((await shareOrCopy({ title: t("title"), text: quoted })) === "copied") toast.success(t("copied"));
  };

  const actions = [
    { key: "picture", label: tx("picture"), icon: ImageDown, run: onPicture },
    { key: "copy", label: t("copy"), icon: Copy, run: () => void copyWithToast(quoted, t("copied")) },
    { key: "highlight", label: tx("highlight"), icon: Highlighter, run: () => setColours(!colours), pressed: colours },
    { key: "notes", label: t("prepNote"), icon: BookOpenText, run: addToNotes },
    { key: "ask", label: tx("askAssistant"), icon: MessageCircleQuestion, run: () => router.push(`/chat?prompt=${encodeURIComponent(`${tx("explainPrompt")}\n${quoted}`)}`) },
    ...(onFill ? [{ key: "fill", label: tx("fillRange"), icon: BetweenHorizontalStart, run: onFill }] : []),
    { key: "share", label: t("share"), icon: Share2, run: () => void share() },
    { key: "favourite", label: t("favorites"), icon: Heart, run: onFavourite, pressed: isFavourite },
    { key: "listen", label: tx("listenFromHere"), icon: Headphones, run: onListen },
    { key: "translate", label: tx("translate"), icon: Languages, run: onTranslate },
    { key: "meeting", label: t("meeting"), icon: CalendarPlus, run: onMeeting },
  ];

  return (
    <div
      role="region"
      aria-label={tx("actionsFor", { citation })}
      data-testid="verse-actions"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-3xl rounded-t-3xl border border-border bg-popover pb-[env(safe-area-inset-bottom)] text-popover-foreground shadow-xl motion-safe:animate-in motion-safe:slide-in-from-bottom-8 sm:bottom-3 sm:rounded-3xl"
    >
      <div className="flex items-center gap-2 ps-4">
        <p role="status" className="min-w-0 flex-1 truncate text-sm font-bold text-primary-readable">
          {citation}
        </p>
        <button type="button" onClick={onClose} aria-label={t("cancelSelection")} className="grid size-11 place-items-center rounded-full hover:bg-muted">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {colours && (
        <div role="group" aria-label={tx("highlight")} className="flex items-center gap-2 px-4 pb-2">
          {HIGHLIGHT_COLOURS.map((c) => (
            <button key={c} type="button" aria-label={tx(`highlightColour_${c}`)} title={tx(`highlightColour_${c}`)} onClick={() => onHighlight(c)} className={`verse-swatch verse-mark-${c} size-11 rounded-full border border-border`} />
          ))}
          <button type="button" onClick={() => onHighlight(null)} className="min-h-11 rounded-full px-4 text-sm font-bold hover:bg-muted">
            {tx("highlightNone")}
          </button>
        </div>
      )}
      <div className="scrollbar-none flex gap-1 overflow-x-auto px-2 pb-2">
        {actions.map(({ key, label, icon: Icon, run, pressed }) => (
          <button
            key={key}
            type="button"
            onClick={run}
            aria-pressed={pressed}
            className="flex min-h-14 min-w-[4.5rem] max-w-28 shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2 text-center text-xs font-bold leading-tight hover:bg-muted aria-pressed:text-primary-readable aria-pressed:[&_svg]:fill-current"
          >
            <Icon aria-hidden className="size-5" />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

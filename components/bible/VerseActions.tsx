"use client";

import { useTranslations } from "next-intl";
import { BookOpenText, CalendarPlus, Copy, Headphones, Heart, ImageDown, Languages, MessageCircleQuestion, Share2, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { useRouter } from "@/i18n/navigation";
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
}) {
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
    { key: "copy", label: t("copy"), icon: Copy, run: () => void copyWithToast(quoted, t("copied")) },
    { key: "share", label: t("share"), icon: Share2, run: () => void share() },
    { key: "picture", label: tx("picture"), icon: ImageDown, run: onPicture },
    { key: "favourite", label: t("favorites"), icon: Heart, run: onFavourite, pressed: isFavourite },
    { key: "listen", label: tx("listenFromHere"), icon: Headphones, run: onListen },
    { key: "ask", label: tx("askAssistant"), icon: MessageCircleQuestion, run: () => router.push(`/chat?prompt=${encodeURIComponent(`${tx("explainPrompt")}\n${quoted}`)}`) },
    { key: "translate", label: tx("translate"), icon: Languages, run: onTranslate },
    { key: "notes", label: t("prepNote"), icon: BookOpenText, run: addToNotes },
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
      <div className="scrollbar-none flex gap-1 overflow-x-auto px-2 pb-2 sm:justify-between">
        {actions.map(({ key, label, icon: Icon, run, pressed }) => (
          <button
            key={key}
            type="button"
            onClick={run}
            aria-pressed={pressed}
            className="flex min-h-14 min-w-[4.5rem] shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold hover:bg-muted aria-pressed:text-primary-readable aria-pressed:[&_svg]:fill-current"
          >
            <Icon aria-hidden className="size-5" />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

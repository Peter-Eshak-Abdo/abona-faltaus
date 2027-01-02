"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { MessageSquarePlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { currentContext, type FeedbackContext } from "@/lib/site-feedback";
import { cn } from "@/lib/utils";

const EVENT = "abona:feedback";
const FeedbackDialog = dynamic(() => import("./FeedbackDialog"), { ssr: false });

/** What is on the screen, and what is selected, is read at the press: opening the window takes the selection away. */
export const openFeedback = () => window.dispatchEvent(new CustomEvent<FeedbackContext>(EVENT, { detail: currentContext() }));

/** In the header of every page, beside the site menu. */
export default function FeedbackButton({ className }: { className?: string }) {
  const t = useTranslations("Feedback");
  return (
    <button
      type="button"
      data-testid="feedback-open"
      // The press must not take the selected words away before they are read.
      onPointerDown={(e) => e.preventDefault()}
      onClick={openFeedback}
      aria-label={t("open")}
      title={t("open")}
      className={cn("grid size-11 shrink-0 place-items-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:w-9", className)}
    >
      <MessageSquarePlus aria-hidden className="size-5" />
    </button>
  );
}

/** Once, in the layout: the window itself (a header has a blurred background, and a fixed window inside one is cut). */
export function FeedbackHost() {
  const [context, setContext] = useState<FeedbackContext | null>(null);
  useEffect(() => {
    const open = (e: Event) => setContext((e as CustomEvent<FeedbackContext>).detail);
    window.addEventListener(EVENT, open);
    return () => window.removeEventListener(EVENT, open);
  }, []);
  return context ? <FeedbackDialog context={context} onClose={() => setContext(null)} /> : null;
}

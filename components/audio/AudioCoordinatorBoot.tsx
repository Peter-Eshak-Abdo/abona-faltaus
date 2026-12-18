"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { installMediaElementBridge } from "@/lib/audio/coordinator";
import { useLocale } from "next-intl";
import { getTtsState, retry, stop as stopTts, subscribeTts } from "@/lib/audio/tts-player";
import { ACTION_LABEL, errorCopy, errorLang } from "@/lib/errors/error-catalog";
import { toast } from "@/lib/toast";

/**
 * Mounted once in the layout: one sound at a time, read-aloud stops when the page changes, and a failure is explained
 * (with Retry) also where the Listen button has no room for it.
 */
export default function AudioCoordinatorBoot() {
  const pathname = usePathname();
  const first = useRef(true);
  useEffect(() => installMediaElementBridge(), []);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    stopTts();
  }, [pathname]);
  const locale = useLocale();
  useEffect(() => {
    let shown: string | null = null;
    return subscribeTts(() => {
      const { status, key, error } = getTtsState();
      if (status !== "error") shown = null;
      else if (key && key !== shown) {
        shown = key;
        if (document.querySelector(`[data-tts-controls="${CSS.escape(key)}"]`)) return; // says it itself
        const code = error === "offline" ? "network.offline" : error === "blocked" ? "audio.blocked" : "audio.tts";
        const copy = errorCopy(code, locale);
        toast.error(copy.title, {
          description: copy.steps[0],
          action: { label: ACTION_LABEL.retry[errorLang(locale)], onClick: retry },
          report: { code, component: "read-aloud", action: `listen ${key}` },
        });
      }
    });
  }, [locale]);
  useEffect(() => {
    const onHide = () => stopTts();
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);
  return null;
}

"use client";

import { useEffect } from "react";
import { normalizePastedText } from "@/lib/normalize-input";

const TEXT_TYPES = new Set(["text", "search", "email", "tel", "url", ""]);

/**
 * Pasted text (Word, WhatsApp, websites) loses its invisible characters and odd spaces before it reaches any
 * field, so search, codes and saved text behave as if it had been typed.
 */
export default function PasteNormalizer() {
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = e.target;
      const area = el instanceof HTMLTextAreaElement;
      if (e.defaultPrevented || !(area || (el instanceof HTMLInputElement && TEXT_TYPES.has(el.type)))) return;
      if (el.readOnly || el.disabled) return;
      const raw = e.clipboardData?.getData("text/plain") ?? "";
      const clean = normalizePastedText(raw, { singleLine: !area });
      if (clean === raw) return; // nothing to fix: the browser's own paste keeps its behaviour
      e.preventDefault();
      // insertText keeps the undo history and fires the `input` event React listens to.
      if (document.execCommand("insertText", false, clean)) return;
      el.setRangeText(clean, el.selectionStart ?? 0, el.selectionEnd ?? 0, "end");
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);
  return null;
}

"use client";

import { toast } from "sonner";
import { localeFromPath } from "@/lib/url-locale";

export type ShareOutcome = "shared" | "copied" | "cancelled" | "failed";

/** Copies text: async Clipboard API, then the legacy textarea path (older iOS, http, webviews). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // permission denied / insecure context: try the legacy path
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * Web Share where the device has it (phones), otherwise copy to the clipboard. Closing the share
 * sheet is "cancelled", not an error.
 */
export async function shareOrCopy(data: { title?: string; text: string; url?: string }): Promise<ShareOutcome> {
  const payload = { title: data.title, text: data.text, url: data.url };
  if (typeof navigator !== "undefined" && typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare(payload))) {
    try {
      await navigator.share(payload);
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
      // NotAllowedError (no user activation) or a broken share target: fall back to copying.
    }
  }
  const copied = await copyText([data.text, data.url].filter(Boolean).join("\n"));
  return copied ? "copied" : "failed";
}

const COPY_FAILED = { ar: "تعذر النسخ. اضغط مطولًا على النص لتحديده ونسخه.", en: "Could not copy. Long-press the text to select and copy it." };

/** Copies, then says what really happened. Resolves to whether the text is on the clipboard. */
export async function copyWithToast(text: string, done: string): Promise<boolean> {
  const ok = await copyText(text);
  if (ok) toast.success(done);
  else toast.error(localeFromPath(window.location.pathname) === "ar" ? COPY_FAILED.ar : COPY_FAILED.en);
  return ok;
}

/** Shares a picture where the device can; otherwise downloads it. */
export async function shareOrDownloadImage(canvas: HTMLCanvasElement, fileName: string, data: { title: string; text: string }): Promise<void> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return;
  const payload = { ...data, files: [new File([blob], fileName, { type: "image/png" })] };
  if (navigator.canShare?.(payload)) {
    try {
      await navigator.share(payload);
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

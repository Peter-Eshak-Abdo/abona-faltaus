"use client";

import { toast } from "@/lib/toast";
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

/** Starts a download. The link must be in the document for Firefox. */
export function downloadUrl(url: string, fileName: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** The picture behind a `data:` URL as a file, or null for any other URL. */
export function dataUrlFile(url: string, name: string): File | null {
  const match = /^data:([\w.+-]+\/[\w.+-]+);base64,(.+)$/.exec(url);
  if (!match) return null;
  const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
  return new File([bytes], `${name}.${match[1].split("/")[1].replace("jpeg", "jpg")}`, { type: match[1] });
}

/** Keeps a picture that lives at a temporary address; the address itself when it cannot be read. */
export async function imageToDataUrl(url: string): Promise<string> {
  if (url.startsWith("data:")) return url;
  try {
    const blob = await (await fetch(url)).blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return url;
  }
}

/** Shares the picture itself where the device can, else the text. */
export async function shareFileOrText(file: File | null, data: { title: string; text: string; url?: string }): Promise<ShareOutcome> {
  const payload = file && { title: data.title, text: data.text, files: [file] };
  if (payload && navigator.canShare?.(payload)) {
    try {
      await navigator.share(payload);
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
    }
  }
  return shareOrCopy(data);
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  downloadUrl(url, fileName);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** The picture as a file, named after what the browser really made (Safari answers a request for WebP with a PNG). */
export async function canvasFile(canvas: HTMLCanvasElement, name: string, type: "image/png" | "image/webp" = "image/png"): Promise<File> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.95));
  if (!blob) throw new Error("the picture could not be written");
  return new File([blob], `${name}.${blob.type === "image/webp" ? "webp" : "png"}`, { type: blob.type });
}
export const downloadFile = (file: File): void => downloadBlob(file, file.name);

/** Shares a picture where the device can; otherwise downloads it. */
export async function shareOrDownloadFile(file: File, data: { title: string; text: string }): Promise<"shared" | "cancelled" | "saved"> {
  const payload = { ...data, files: [file] };
  if (navigator.canShare?.(payload)) {
    try {
      await navigator.share(payload);
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
    }
  }
  downloadFile(file);
  return "saved";
}

export const shareOrDownloadImage = async (canvas: HTMLCanvasElement, fileName: string, data: { title: string; text: string }): Promise<void> => void (await shareOrDownloadFile(await canvasFile(canvas, fileName.replace(/\.png$/, "")), data));

/** Puts a picture on the clipboard. Safari only accepts the promise of it, made inside the click itself. */
export async function copyImage(png: Promise<Blob>): Promise<boolean> {
  try {
    if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) throw new Error("no image clipboard");
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return true;
  } catch {
    await png.catch(() => undefined);
    return false;
  }
}

"use client";

import { preload } from "react-dom";

/** The file behind the "Noto Sans Coptic" @font-face in app/globals.css (OFL, Coptic subset, 14 KB). */
const COPTIC_FONT = "/fonts/noto-sans-coptic.woff2";

/**
 * Preloads the Coptic face on the pages whose main text is Coptic (Mass, Tasbeha, prayers, hymns).
 * A client component on purpose: a preload declared by a server component or by next/font also fires when a
 * link to the page is merely prefetched, and the browser then warns about a file nobody used.
 */
export default function CopticFontPreload() {
  preload(COPTIC_FONT, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return null;
}

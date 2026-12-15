import { Noto_Sans_Coptic } from "next/font/google";

/**
 * The Coptic face, preloaded. Only the pages whose main text is Coptic import it (Mass, Tasbeha, prayers,
 * hymns); the root layout declares the same face without preload, so the other routes do not pay for it.
 * Same CSS variable: the class on the page wrapper overrides the one on <html>.
 */
export const copticPreloaded = Noto_Sans_Coptic({
  subsets: ["coptic"],
  display: "swap",
  weight: "400",
  preload: true,
  variable: "--font-noto-coptic",
});

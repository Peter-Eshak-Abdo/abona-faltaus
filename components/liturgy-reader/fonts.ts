import { Noto_Naskh_Arabic } from "next/font/google";

/** Naskh for the liturgical Arabic text (the UI keeps Vazirmatn); loaded only by the Mass and Tasbeha pages. */
export const naskh = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  weight: ["400", "700"],
  display: "swap",
  variable: "--font-naskh",
});

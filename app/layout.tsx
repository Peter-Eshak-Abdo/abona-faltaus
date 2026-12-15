import type { ReactNode } from "react";
import "./globals.css";
import "./liturgical-themes.css";

type Props = {
  children: ReactNode;
};

/** Root pass-through — html/body live in app/[locale]/layout.tsx */
export default function RootLayout({ children }: Props) {
  return children;
}

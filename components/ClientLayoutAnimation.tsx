"use client";
import { type ReactNode, useState } from "react";
import { usePathname } from "next/navigation";
import { currentDirection, isPictured, useBackTransition } from "@/lib/navigation/back-transition";

/**
 * The page's single <main> landmark, with the animation between pages (styles: "Page changes" in globals.css):
 * a short fade going forward; going back, the earlier page comes from behind (lib/navigation/back-transition.ts).
 *
 * The first page has no animation. Fading it in rendered the server HTML with opacity 0, so nothing was visible until
 * the JavaScript had loaded and hydrated (Lighthouse mobile: 3.5-5 s of "element render delay" on every page).
 */
export default function ClientLayoutAnimation({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [shown, setShown] = useState<{ path: string; enter?: "fade" | "back" }>({ path: pathname });
  if (shown.path !== pathname) setShown({ path: pathname, enter: isPictured() ? undefined : currentDirection() === "back" ? "back" : "fade" });
  useBackTransition(pathname);
  return (
    <main id="main-content" tabIndex={-1} key={pathname} data-enter={shown.enter}>
      {children}
    </main>
  );
}

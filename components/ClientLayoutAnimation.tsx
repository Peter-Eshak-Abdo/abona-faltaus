"use client";
import { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";

/**
 * The page's single <main> landmark, with a fade between pages.
 *
 * `initial={false}`: the first page is NOT faded in. Fading it in rendered the server HTML with
 * opacity 0, so nothing was visible until the JavaScript had loaded and hydrated (Lighthouse mobile:
 * 3.5-5 s of "element render delay" on every page). Later navigations still fade.
 */
export default function ClientLayoutAnimation({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.main
        id="main-content"
        tabIndex={-1}
        key={pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3 }}
      >
        {children}
      </motion.main>
    </AnimatePresence>
  );
}

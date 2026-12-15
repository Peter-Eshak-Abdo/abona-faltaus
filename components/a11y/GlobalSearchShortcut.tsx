"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";

const GlobalSearchModal = dynamic(() => import("@/components/navigation/GlobalSearchModal"), { ssr: false });

/** Ctrl/⌘ + K opens the site-wide search from any page (the modal is loaded on first use). */
export default function GlobalSearchShortcut() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return open ? <GlobalSearchModal isOpen onClose={() => setOpen(false)} /> : null;
}

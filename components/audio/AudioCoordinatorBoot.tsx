"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { installMediaElementBridge } from "@/lib/audio/coordinator";
import { stop as stopTts } from "@/lib/audio/tts-player";

/** Mounted once in the layout: one sound at a time, and read-aloud stops when the page changes. */
export default function AudioCoordinatorBoot() {
  const pathname = usePathname();
  const first = useRef(true);
  useEffect(() => installMediaElementBridge(), []);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    stopTts();
  }, [pathname]);
  useEffect(() => {
    const onHide = () => stopTts();
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);
  return null;
}

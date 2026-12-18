"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { dayFlight, EAGLE_EVENT, flyOnce, type EagleFlight } from "@/lib/eagle";

const EagleVerseNotification = dynamic(() => import("@/components/eagle/EagleVerseNotification"), { ssr: false });

/** After the page has settled; later again while something else has the screen. */
const FIRST_LOOK_MS = 6_000;
const LOOK_AGAIN_MS = 20_000;
/** A dialog, the tour or a keyboard in use: not now. */
const busyScreen = () => !!document.querySelector('[role="dialog"], [role="alertdialog"], [aria-modal="true"]') || /^(?:INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "");

/** Brings the Verse of the Day once a day, and when asked (a verse push in the open app, Settings). One at a time. */
export default function EagleHost() {
  const [flight, setFlight] = useState<EagleFlight | null>(null);

  useEffect(() => {
    const onFlight = (e: Event) => setFlight((now) => now ?? (e as CustomEvent<EagleFlight>).detail);
    window.addEventListener(EAGLE_EVENT, onFlight);
    const look = () => {
      if (!busyScreen()) flyOnce(dayFlight());
    };
    const first = setTimeout(look, FIRST_LOOK_MS);
    const again = setInterval(look, LOOK_AGAIN_MS);
    return () => {
      window.removeEventListener(EAGLE_EVENT, onFlight);
      clearTimeout(first);
      clearInterval(again);
    };
  }, []);

  return flight && <EagleVerseNotification key={flight.id} flight={flight} onDone={() => setFlight(null)} />;
}

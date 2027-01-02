"use client";

import { useMemo } from "react";
import { homeOf, LAYOUT_KEYS, looksOf, pinsOf, sectionByCode, sectionOfPath, sectionsOf, type SectionLook } from "@/lib/layout-prefs";
import type { SiteSection } from "@/lib/site-sections";
import { useStoredState } from "@/lib/use-stored-state";

const sectionList = (codes: string): SiteSection[] => [...codes].map(sectionByCode).filter((s) => s !== undefined);

/** The reader's arrangement of the site (lib/layout-prefs.ts) with its setters. */
export function useLayout() {
  const [storedSections, setSections] = useStoredState<string | null>(LAYOUT_KEYS.sections, null);
  const [storedHome, setHome] = useStoredState<string | null>(LAYOUT_KEYS.home, null);
  const [storedPins, setPins] = useStoredState<string | null>(LAYOUT_KEYS.pins, null);
  const [bar, setBar] = useStoredState<boolean>(LAYOUT_KEYS.bar, false);
  const [header, setHeader] = useStoredState<boolean>(LAYOUT_KEYS.header, false);
  const [storedLooks, setLooks] = useStoredState<string>(LAYOUT_KEYS.looks, "");
  const sections = useMemo(() => sectionsOf(storedSections), [storedSections]);
  const home = useMemo(() => homeOf(storedHome), [storedHome]);
  const pins = pinsOf(storedPins);
  const looks = useMemo(() => looksOf(storedLooks), [storedLooks]);
  return {
    sections, setSections,
    homeSections: useMemo(() => sectionList(sections.shown), [sections]),
    home, setHome,
    pins, setPins,
    pinned: useMemo(() => sectionList(pins), [pins]),
    bar: bar === true, setBar,
    header: header === true, setHeader,
    looks, setLooks,
  };
}

const NONE: SectionLook = {};
export function useSectionLook(pathname: string): SectionLook {
  const [stored] = useStoredState<string>(LAYOUT_KEYS.looks, "");
  return useMemo(() => looksOf(stored)[sectionOfPath(pathname)?.code ?? ""] ?? NONE, [stored, pathname]);
}

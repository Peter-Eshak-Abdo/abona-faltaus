"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, Music2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Modal from "@/components/shell/Modal";
import { Link } from "@/i18n/navigation";
import { type Hymn, hymnOf, type SlideLike } from "@/lib/hymns";
import HymnView from "./HymnView";
import { useHymns } from "./store";

/**
 * On a slide that sings a hymn of our library: a button that plays it over the slide, with the link to its own page. It finds
 * the hymn by itself (see `hymnOf`), so a hymn that is added tomorrow lights up here without a line of code.
 * `slide`: the section to open again when the reader comes back from the hymn's page.
 */
export default function HymnLink({ section, slide, flip = false }: { section: SlideLike; slide: string | null; flip?: boolean }) {
  const hymns = useHymns();
  const hymn = hymnOf(section, hymns);
  const [open, setOpen] = useState(false);
  const t = useTranslations("HymnPlayer");
  const locale = useLocale();
  if (!hymn) return null;
  return (
    <>
      <button
        type="button"
        data-testid="hymn-link"
        onClick={() => setOpen(true)}
        className="my-1 flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold text-card-foreground shadow-sm hover:bg-muted"
      >
        <Music2 aria-hidden className="size-4 text-primary-readable" />
        <span className="text-start">{t("listenHere", { name: locale === "ar" ? hymn.name.ar : hymn.name.en })}</span>
      </button>
      {open && <Overlay hymn={hymn} onClose={() => setOpen(false)} slide={slide} flip={flip} />}
    </>
  );
}

function Overlay({ hymn, onClose, slide, flip }: { hymn: Hymn; onClose: () => void; slide: string | null; flip: boolean }) {
  const t = useTranslations("HymnPlayer");
  const locale = useLocale();
  /** The address of the service remembers the slide, so that Back opens it again. */
  const remember = () => {
    if (!slide) return; // a part inside another one: the reader restores the place by itself
    const url = new URL(window.location.href);
    url.searchParams.set("slide", slide);
    if (flip) url.searchParams.set("flip", "1");
    else url.searchParams.delete("flip");
    window.history.replaceState(window.history.state, "", url);
  };
  return createPortal(
    // Not a swipe and not a key for the slide underneath.
    <div data-hymn-overlay onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <Modal title={locale === "ar" ? hymn.name.ar : hymn.name.en} onClose={onClose} className="h-[88dvh] max-w-3xl" flush>
        <HymnView hymn={hymn} />
        <Link href={{ pathname: "/al7an", query: { hymn: hymn.id, back: "1" } }} onClick={remember} className="flex min-h-12 items-center justify-center gap-2 border-t border-border font-bold text-primary-readable hover:bg-muted">
          <Maximize2 aria-hidden className="size-4" /> {t("openPage")}
        </Link>
      </Modal>
    </div>,
    document.body,
  );
}

"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import Modal from "@/components/shell/Modal";
import { Skeleton } from "@/components/ui/skeleton";
import type { CardText } from "@/lib/verse-card";

// Painting code only for those who make a picture.
const StudioEditor = dynamic(() => import("@/components/studio/StudioEditor"), { loading: () => <Skeleton className="mx-auto aspect-square w-full max-w-sm rounded-xl" /> });

/** A verse or a saying as a picture, over the page where it is read. */
export default function StudioDialog({ texts, onClose, fileName }: { texts: readonly CardText[]; onClose: () => void; fileName?: string }) {
  const t = useTranslations("Studio");
  return (
    <Modal title={t("title")} onClose={onClose} className="sm:max-w-2xl lg:max-w-5xl">
      <StudioEditor texts={texts} fileName={fileName} />
    </Modal>
  );
}

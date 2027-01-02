import { Suspense } from "react";
import CopticFontPreload from "@/components/CopticFontPreload";
import HymnsPage, { HymnsFromAddress } from "@/components/hymns/HymnsPage";
import type { Hymn } from "@/lib/hymns";
import data from "@/public/data/hymns.json";

export default function Al7anPage() {
  const hymns = data.hymns as Hymn[];
  return (
    <>
      <CopticFontPreload />
      <Suspense fallback={<HymnsPage hymns={hymns} open={null} />}>
        <HymnsFromAddress hymns={hymns} />
      </Suspense>
    </>
  );
}

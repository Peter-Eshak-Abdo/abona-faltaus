import { Suspense } from "react";
import { Alexandria } from "next/font/google";
import Monastery from "@/components/concepts/Monastery";
import PageSkeleton from "@/components/loading/PageSkeleton";
import TodayPage from "@/components/shell/TodayPage";
import { CONCEPTS } from "@/lib/design-concepts";

const alexandria = Alexandria({ subsets: ["arabic", "latin"], display: "swap", preload: false, variable: "--font-alexandria" });

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton variant="cards" width="xl" />}>
      <TodayPage title={CONCEPTS[2].name.ar} variant="cards">
        <div className={alexandria.variable}>
          <Monastery />
        </div>
      </TodayPage>
    </Suspense>
  );
}

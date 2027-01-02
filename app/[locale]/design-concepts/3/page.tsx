import { Suspense } from "react";
import { Alexandria } from "next/font/google";
import Monastery from "@/components/concepts/Monastery";
import PageSkeleton from "@/components/loading/PageSkeleton";
import TodayPage from "@/components/shell/TodayPage";

const alexandria = Alexandria({ subsets: ["arabic", "latin"], display: "swap", preload: false, variable: "--font-alexandria" });

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton variant="cards" width="xl" />}>
      <TodayPage title="الدير الرقمي المعاصر" variant="cards">
        <div className={alexandria.variable}>
          <Monastery />
        </div>
      </TodayPage>
    </Suspense>
  );
}

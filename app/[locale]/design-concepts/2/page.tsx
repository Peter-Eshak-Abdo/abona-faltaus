import { Suspense } from "react";
import { Reem_Kufi } from "next/font/google";
import Mihrab from "@/components/concepts/Mihrab";
import PageSkeleton from "@/components/loading/PageSkeleton";
import TodayPage from "@/components/shell/TodayPage";

const kufi = Reem_Kufi({ subsets: ["arabic", "latin"], display: "swap", preload: false, variable: "--font-kufi" });

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton variant="cards" width="xl" />}>
      <TodayPage title="محراب النور" variant="cards">
        <div className={kufi.variable}>
          <Mihrab />
        </div>
      </TodayPage>
    </Suspense>
  );
}

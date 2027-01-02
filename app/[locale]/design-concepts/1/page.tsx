import { Suspense } from "react";
import Manuscript from "@/components/concepts/Manuscript";
import PageSkeleton from "@/components/loading/PageSkeleton";
import TodayPage from "@/components/shell/TodayPage";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton variant="cards" width="xl" />}>
      <TodayPage title="المخطوطة القبطية المضيئة" variant="cards">
        <Manuscript />
      </TodayPage>
    </Suspense>
  );
}

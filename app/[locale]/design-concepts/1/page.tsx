import { Suspense } from "react";
import Manuscript from "@/components/concepts/Manuscript";
import PageSkeleton from "@/components/loading/PageSkeleton";
import TodayPage from "@/components/shell/TodayPage";
import { CONCEPTS } from "@/lib/design-concepts";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton variant="cards" width="xl" />}>
      <TodayPage title={CONCEPTS[0].name.ar} variant="cards">
        <Manuscript />
      </TodayPage>
    </Suspense>
  );
}

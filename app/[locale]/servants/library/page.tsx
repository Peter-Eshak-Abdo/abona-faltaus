import { Suspense } from "react";
import PageSkeleton from "@/components/loading/PageSkeleton";
import LibraryPage from "@/components/servants/LibraryPage";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton variant="cards" width="xl" />}>
      <LibraryPage />
    </Suspense>
  );
}

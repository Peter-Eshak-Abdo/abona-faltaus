import { SectionSkeleton } from "@/components/loading/PageSkeleton";
import { Skeleton } from "@/components/ui/skeleton";

/** The home page's own shape: the top row, the emblem and title, then the cards and sections. */
export default function Loading() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-3 pb-6 pt-2 sm:px-4">
      <div aria-hidden className="flex items-center justify-between">
        <Skeleton className="h-11 w-40 rounded-full" />
        <Skeleton className="size-11 rounded-full" />
      </div>
      <div aria-hidden className="flex flex-col items-center gap-3">
        <Skeleton className="size-28 rounded-full sm:size-32 xl:hidden" />
        <Skeleton className="h-10 w-72 max-w-full" />
        <Skeleton className="h-9 w-48 rounded-full" />
      </div>
      <SectionSkeleton variant="cards" />
    </div>
  );
}

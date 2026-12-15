import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** One placeholder block. Decorative: the surrounding region says "loading" once (see PageSkeleton). */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn("skeleton rounded-lg bg-muted", className)} {...props} />;
}

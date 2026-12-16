"use client";

import type { ReactNode } from "react";
import PageSkeleton from "@/components/loading/PageSkeleton";
import { useIsClient } from "@/lib/use-stored-state";

/**
 * For pages that open on "today". They are prerendered at build time, so the HTML holds the day of the last
 * deploy: it would not match the visitor's day (hydration error) and would show the wrong day for a moment.
 * The skeleton is prerendered instead, and the page itself starts in the browser.
 */
export default function TodayPage({ title, variant, children }: { title: string; variant: "reader" | "cards"; children: ReactNode }) {
  return useIsClient() ? children : <PageSkeleton title={title} variant={variant} rows />;
}

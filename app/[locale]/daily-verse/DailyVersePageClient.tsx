"use client";
import { useSearchParams } from "next/navigation";
import DailyVerseCard, { SavedVerses } from "@/components/daily-verse/DailyVerseCard";
import { cairoDayNumber } from "@/lib/daily-verse";

/** ?d=YYYY-MM-DD (from a shared link or a notification) opens that day's verse. */
function offsetFromParam(d: string | null): number {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return 0;
  const ms = Date.parse(`${d}T00:00:00Z`);
  if (Number.isNaN(ms)) return 0;
  return Math.floor(ms / 86_400_000) - cairoDayNumber();
}

export default function DailyVersePageClient() {
  const params = useSearchParams();
  const initialOffset = offsetFromParam(params.get("d"));
  return (
    <>
      <DailyVerseCard key={initialOffset} initialOffset={initialOffset} />
      <SavedVerses />
    </>
  );
}

export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { verifyCronAuth } from "@/lib/api-guard";
import { cairoDayNumber, dailyVerseIndex, dayNumberToIso, type DailyVerseEntry } from "@/lib/daily-verse";
import { cairoSlot, sendKey } from "@/lib/notifications/schedule";
import { outcomeResponse, sendBroadcastOnce } from "@/lib/notifications/send";
import poolFile from "@/public/data/daily-verses.json";

const pool = (poolFile as { verses: DailyVerseEntry[] }).verses;
// Other slots of the day read further along other cycles, so they differ from the morning verse.
const SLOT_SHIFT = { morning: 0, afternoon: 100_003, evening: 200_017 } as const;

/**
 * Verse notification (scheduled 3×/day by GitHub Actions, plus Vercel cron as a backup). The morning
 * one is the Verse of the Day the app shows (same deterministic pick); every slot is sent once.
 */
export async function GET(request: Request) {
  const denied = verifyCronAuth(request);
  if (denied) return denied;

  const now = new Date();
  const { slot } = cairoSlot(now);
  const day = cairoDayNumber(now);
  const verse = pool[dailyVerseIndex(pool.length, day + SLOT_SHIFT[slot])];
  if (!verse) return NextResponse.json({ error: "No verses" }, { status: 500 });

  const prompt = `ما هو التفسير الآبائي والروحي للآية: "${verse.text}" (${verse.ref})؟`;
  const outcome = await sendBroadcastOnce({
    kind: "verse",
    key: sendKey("verse", now),
    title: slot === "morning" ? "آية اليوم" : "آية للتأمل",
    body: `${verse.text}\n(${verse.ref})`,
    path: slot === "morning" ? `/daily-verse?d=${dayNumberToIso(day)}` : "/daily-verse",
    buttons: [
      { id: "interpret-verse", text: "📖 تفسير الآية", path: `/chat?bot=bible-interpreter&prompt=${encodeURIComponent(prompt)}` },
      { id: "share-verse", text: "📲 مشاركة الآية", path: `/daily-verse?d=${dayNumberToIso(day)}` },
    ],
  });
  const { body, status } = outcomeResponse(outcome);
  return NextResponse.json(body, { status });
}

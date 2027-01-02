export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { verifyCronAuth } from "@/lib/api-guard";
import { pickQuote, type FathersQuote } from "@/lib/fathers-quotes";
import { sendKey } from "@/lib/notifications/schedule";
import { outcomeResponse, sendBroadcastOnce } from "@/lib/notifications/send";
import file from "@/public/data/fathers-quotes.json";

/**
 * Fathers' quote notification, one per slot. The saying is chosen by the date from the file the page reads, so the
 * notification and the page show the same one, and no database stands between the scheduler and the reader.
 */
export async function GET(request: Request) {
  const denied = verifyCronAuth(request);
  if (denied) return denied;

  const quote = pickQuote(file.quotes as FathersQuote[]);
  if (!quote) return NextResponse.json({ error: "No quotes" }, { status: 500 });
  const outcome = await sendBroadcastOnce({
    kind: "quote",
    key: sendKey("quote"),
    title: "قول اليوم من الآباء",
    body: `☦️ ${quote.quote}\n👤 ${quote.author}`,
    path: `/daily-verse?q=${quote.id}`,
  });
  const { body, status } = outcomeResponse(outcome);
  return NextResponse.json(body, { status });
}

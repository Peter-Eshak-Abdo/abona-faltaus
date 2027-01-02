// lib/offline/today.ts — the data today's main pages ask for, with the cache each rule in next.config.js reads it from.
import { getCopticDate } from "@/lib/coptic-date";
import { STAGE_PROGRESS_KEY, QUIZ_STAGE_COUNT } from "@/lib/church-quiz-levels";
import { egyptIsoDate, egyptToday } from "@/lib/egypt-date";

/** Quiz stages ready to play ahead of the last one passed. */
const STAGES_AHEAD = 10;

function nextStages(): number[] {
  let passed = 0;
  try {
    passed = Number(JSON.parse(localStorage.getItem(STAGE_PROGRESS_KEY) ?? "{}").highestPassed) || 0;
  } catch {
    // storage blocked: the first stages
  }
  return Array.from({ length: STAGES_AHEAD }, (_, i) => passed + 1 + i).filter((n) => n <= QUIZ_STAGE_COUNT);
}

export function todayFiles(): string[] {
  const { month, day } = getCopticDate(egyptToday());
  return [
    "/data/daily-verses.json",
    "/data/fathers-quotes.json",
    `/api/readings?date=${egyptIsoDate()}`,
    `/api/synaxarium?month=${month}&day=${day}`,
    "/api/exam/individual/questions?counts=1",
    ...nextStages().map((n) => `/api/exam/individual/questions?stage=${n}`),
  ];
}

/** Which Cache Storage bucket answers for an address without a connection. */
export function dataBucket(url: string): string | null {
  if (url.includes("/bible-json/chunks/")) return url.includes("?v=") ? "bible-chunks" : "static-json-cache";
  if (url.includes("/liturgy-data/")) return "liturgy-data";
  if (/^\/api\/(?:readings|synaxarium)/.test(url)) return "orthodox-data-cache";
  if (url.startsWith("/api/exam/individual/questions")) return "quiz-stages";
  return url.endsWith(".json") ? "static-json-cache" : null;
}

/**
 * Keeps today's data, quietly; what is there already is not fetched again. The quiz only for those who play it: twelve
 * requests from every new visitor would use up the limit of a church hall behind one address.
 */
export async function keepToday(): Promise<void> {
  const plays = await caches.has("quiz-stages");
  for (const url of todayFiles()) {
    const name = dataBucket(url);
    if (!name || (name === "quiz-stages" && !plays)) continue;
    const cache = await caches.open(name);
    if (await cache.match(url)) continue;
    const res = await fetch(url);
    if (res.status === 429) return;
    if (res.ok) await cache.put(url, res);
  }
}

import { guardRateLimit } from "@/lib/api-guard";
import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import yaml from "js-yaml";
import { getLiturgicalDay } from "@/lib/coptic-liturgical-engine";
import { katamerosKey, resolveKatameros } from "@/lib/katameros/lectionary";
import { bibles, katamerosTable } from "@/lib/katameros/server";
import { dayTexts } from "@/lib/katameros/text";

const SYNAXARIUM_DIR = path.join(process.cwd(), "data", "coptish-datastore", "data", "readings", "synaxarium");

const MONTH_SLUGS: Record<number, string> = {
  1: "tout", 2: "baba", 3: "hator", 4: "kiahk", 5: "toba",
  6: "amshir", 7: "baramhat", 8: "baramouda", 9: "bashans",
  10: "paona", 11: "epep", 12: "mesra", 13: "nasie",
};

type Localized = { arabic?: string; coptic?: string; english?: string };
type SynaxariumFile = { commemorations?: Array<{ title?: Localized; text?: Localized }> };

let synaxariumFileIndex: Map<string, string> | null = null;

/** file name ("kiahk-3.yml") -> absolute path, built once from the synaxarium directory listing. */
function getSynaxariumFileIndex(): Map<string, string> {
  if (synaxariumFileIndex) return synaxariumFileIndex;
  const index = new Map<string, string>();
  try {
    for (const entry of fs.readdirSync(SYNAXARIUM_DIR, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".yml")) index.set(entry.name, path.join(SYNAXARIUM_DIR, entry.name));
    }
  } catch (err) {
    console.error("Synaxarium directory unavailable:", err);
  }
  synaxariumFileIndex = index;
  return index;
}

function loadSynaxariumForDay(month: number, day: number) {
  try {
    if (!Number.isInteger(month) || !Number.isInteger(day)) return [];
    if (month < 1 || month > 13 || day < 1 || day > 30) return [];

    const slug = MONTH_SLUGS[month];
    if (!slug) return [];

    // The opened path never comes from the request: it is looked up in a map built from the
    // directory listing (CodeQL js/path-injection).
    const filePath = getSynaxariumFileIndex().get(`${slug}-${day}.yml`);
    if (!filePath) return [];

    const fileContent = fs.readFileSync(filePath, "utf-8");
    const parsed = yaml.load(fileContent) as SynaxariumFile | null;

    if (parsed && Array.isArray(parsed.commemorations)) {
      // 30 of the 886 entries have no Arabic yet: show their English rather than an empty entry.
      return parsed.commemorations
        .map((item) => ({
          titleAr: item.title?.arabic || item.title?.english || "",
          titleEn: item.title?.english || "",
          textAr: item.text?.arabic || item.text?.english || "",
          textEn: item.text?.english || "",
        }))
        .filter((item) => item.titleAr || item.textAr);
    }
    return [];
  } catch (err) {
    console.error("Synaxarium loader error:", err);
    return [];
  }
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * GET /api/readings?date=yyyy-mm-dd — the day's Katameros readings and synaxarium. The day is worked out here
 * (lib/katameros/lectionary.ts), never trusted from the client, and the answer for a date never changes, so it is
 * cacheable by the CDN and by the service worker (offline reading).
 */
export async function GET(request: Request) {
  const limited = guardRateLimit(request, "readings", 120);
  if (limited) return limited;
  const match = ISO_DATE.exec(new URL(request.url).searchParams.get("date") ?? "");
  const [year, month, day] = match ? match.slice(1).map(Number) : [0, 0, 0];
  const date = new Date(year, month - 1, day);
  // The computus and the fixed Julian offsets of the engine hold for 1900-2099.
  if (!match || year < 1900 || year > 2099 || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return NextResponse.json({ error: "date must be yyyy-mm-dd" }, { status: 400 });
  }
  try {
    const context = getLiturgicalDay(date);
    const body = {
      title: context.nameAr,
      titleEn: context.nameEn,
      season: context.season,
      dayTune: context.tune,
      liturgicalContext: context,
      source: katamerosKey(year, month, day),
      ...dayTexts(resolveKatameros(katamerosTable(), year, month, day), bibles),
      synaxarium: loadSynaxariumForDay(context.coptic.month, context.coptic.day),
    };
    return NextResponse.json(body, {
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400" },
    });
  } catch (error) {
    console.error("Katameros server error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

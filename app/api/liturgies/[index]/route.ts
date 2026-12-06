// GET /api/liturgies/[index] — one liturgy document. All documents are prerendered at build time
// (static JSON on the CDN), so the 55 MB liturgy dataset never ships in the client bundle.
import { NextResponse } from "next/server";
import { ALL_LITURGIES, getLiturgyByIndex } from "@/lib/liturgies";

export const dynamicParams = false;

export function generateStaticParams() {
  return ALL_LITURGIES.map((_, index) => ({ index: String(index) }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ index: string }> }) {
  const { index } = await params;
  const doc = /^\d+$/.test(index) ? getLiturgyByIndex(Number(index)) : null;
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(doc);
}

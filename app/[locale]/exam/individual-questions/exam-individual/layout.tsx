// Generated from lib/route-metadata.ts — per-route <title>/description/canonical (client pages
// cannot export metadata) and, where the page has none, a visually hidden <h1>.
import type { Metadata } from "next";
import { routeHiddenH1, routeMetadata } from "@/lib/route-metadata";
import RouteHiddenH1 from "@/components/RouteHiddenH1";

const ROUTE = "/exam/individual-questions/exam-individual" as const;
type Props = { children: React.ReactNode; params: Promise<Record<string, string>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, ...rest } = await params;
  return routeMetadata(ROUTE, locale);
}

export default async function RouteLayout({ children, params }: Props) {
  const { locale } = await params;
  const h1 = routeHiddenH1(ROUTE, locale);
  return (
    <>
      {h1 && <RouteHiddenH1 route={ROUTE} text={h1} />}
      {children}
    </>
  );
}

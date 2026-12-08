// Generated from lib/route-metadata.ts — per-route <title>/description/canonical (client pages
// cannot export metadata) and, where the page has none, a visually hidden <h1>.
import { routeHiddenH1 } from "@/lib/route-metadata";
import RouteHiddenH1 from "@/components/RouteHiddenH1";

const ROUTE = "/liturgies" as const;
type Props = { children: React.ReactNode; params: Promise<Record<string, string>> };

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

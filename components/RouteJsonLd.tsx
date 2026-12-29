"use client";

import JsonLd from "@/components/JsonLd";
import { useIsRoute } from "@/components/RouteHiddenH1";

/** A page's structured data, in its own HTML only: the pages under it are inside its layout too. */
export default function RouteJsonLd({ route, data }: { route: string; data: object }) {
  return useIsRoute(route) ? <JsonLd data={data} /> : null;
}

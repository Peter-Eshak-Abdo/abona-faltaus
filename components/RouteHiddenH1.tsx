"use client";
// Visually hidden <h1> for pages that render none. Layouts also wrap their child routes, so the
// heading is shown only on the layout's OWN route (e.g. /bible, not /bible/day, which has its own).
import { usePathname } from "next/navigation";

function routeToRegExp(route: string) {
  const pattern = route
    .split("/")
    .map((seg) => (/^\[.+\]$/.test(seg) ? "[^/]+" : seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("/");
  return new RegExp(`^${pattern}/?$`);
}

/** Whether the open page is `route` itself and not one below it: a layout also wraps the routes under it. */
export function useIsRoute(route: string): boolean {
  const pathname = usePathname() || "/";
  // Default locale (ar) has no prefix; strip the others.
  const path = pathname.replace(/^\/(en|cop|ar)(?=\/|$)/, "") || "/";
  return routeToRegExp(route).test(path);
}

export default function RouteHiddenH1({ route, text }: { route: string; text: string }) {
  return useIsRoute(route) ? <h1 className="sr-only">{text}</h1> : null;
}

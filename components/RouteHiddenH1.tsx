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

export default function RouteHiddenH1({ route, text }: { route: string; text: string }) {
  const pathname = usePathname() || "/";
  // Default locale (ar) has no prefix; strip the others.
  const path = pathname.replace(/^\/(en|cop|ar)(?=\/|$)/, "") || "/";
  if (!routeToRegExp(route).test(path)) return null;
  return <h1 className="sr-only">{text}</h1>;
}

/** Locale from a raw URL path, for pages rendered outside the next-intl provider (global 404 and error pages). */
export function localeFromPath(pathname: string | null): "ar" | "en" {
  return /^\/(en|cop)(\/|$)/.test(pathname ?? "") ? "en" : "ar";
}

export function homeHref(pathname: string | null): string {
  const m = /^\/(en|cop)(?=\/|$)/.exec(pathname ?? "");
  return m ? `/${m[1]}` : "/";
}

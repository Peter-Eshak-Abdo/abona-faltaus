"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowRight, Home } from "lucide-react";
import { homeHref, localeFromPath } from "@/lib/url-locale";
import { useIsClient } from "@/lib/use-stored-state";

const TEXT = {
  ar: { title: "يبدو أنك ضللت الطريق", body: "الصفحة التي تحاول الوصول إليها غير موجودة أو تم نقلها.", back: "العودة للسابق", home: "الصفحة الرئيسية" },
  en: { title: "It seems you lost your way", body: "This page does not exist or has moved.", back: "Go back", home: "Home page" },
} as const;

export default function NotFound() {
  const router = useRouter();
  // One static file answers every unknown URL, so the address is known only in the browser: hydrate with the
  // same Arabic text, then switch.
  const path = usePathname();
  const pathname = useIsClient() ? path : null;
  const locale = localeFromPath(pathname);
  const t = TEXT[locale];
  const home = homeHref(pathname);

  // Rendered outside app/[locale] (the root layout is a pass-through), so it brings its own document.
  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <head>
        <title>{`404 — ${t.title}`}</title>
      </head>
      <body>
        <main className="flex min-h-dvh flex-col items-center justify-center p-4">
          <div className="grid w-full max-w-md justify-items-center gap-4 rounded-2xl border border-border bg-card p-6 text-center text-card-foreground shadow-sm">
            <p aria-hidden className="font-heading text-6xl font-bold text-primary-readable">404</p>
            <h1 className="font-heading text-2xl font-bold">{t.title}</h1>
            <p className="leading-relaxed text-muted-foreground">{t.body}</p>
            <Image src="/images/IMG-20240512-WA0001.jpg" alt="" width={300} height={350} loading="eager" className="max-h-60 w-auto rounded-2xl object-cover" />
            <div className="flex flex-wrap justify-center gap-2">
              <Link href={home} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 font-bold text-primary-foreground">
                <Home aria-hidden className="size-4" /> {t.home}
              </Link>
              <button
                type="button"
                onClick={() => {
                  if (window.history.length > 1) router.back();
                  else router.push(home);
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-5 font-bold hover:bg-muted"
              >
                <ArrowRight aria-hidden className="size-4 ltr:rotate-180" /> {t.back}
              </button>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}

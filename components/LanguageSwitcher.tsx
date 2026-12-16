"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { Languages } from "lucide-react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { locales, type AppLocale } from "@/i18n/routing";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/** Changes the language of the interface, here and (when signed in) on the account. */
export function useSwitchLocale() {
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  const persistLocale = async (next: AppLocale) => {
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000; samesite=lax`;
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await supabase
          .from("profiles")
          .update({ preferred_locale: next })
          .eq("id", user.id);
      }
    } catch {
      // Cookie still applies for guests / offline
    }
  };

  const switchTo = (nextLocale: AppLocale) => {
    if (nextLocale === locale) return;

    startTransition(async () => {
      await persistLocale(nextLocale);
      // Keep the query and hash: /exam/…?level=1 or a shared verse must open the same thing in the new language.
      router.replace(`${pathname}${window.location.search}${window.location.hash}`, { locale: nextLocale });
      router.refresh();
    });
  };

  return { switchTo, pending };
}

export default function LanguageSwitcher({ className, compact }: { className?: string; compact?: boolean }) {
  const t = useTranslations("Language");
  const locale = useLocale();
  const { switchTo, pending } = useSwitchLocale();

  return (
    <label
      className={cn(
        "inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm text-card-foreground",
        pending && "opacity-60 pointer-events-none",
        className,
      )}
      title={t("hint")}
    >
      <Languages className="size-5 shrink-0 text-primary-readable" aria-hidden />
      {!compact && (
        <span className="flex-1 text-sm font-bold">
          {t("label")}
        </span>
      )}
      <select
        aria-label={t("label")}
        value={locale}
        onChange={(e) => switchTo(e.target.value as AppLocale)}
        className="min-h-10 cursor-pointer border-0 bg-transparent pe-1 text-sm font-semibold outline-none"
      >
        {locales.map((code) => (
          <option key={code} value={code} lang={code} className="bg-popover text-popover-foreground">
            {t(code)}
          </option>
        ))}
      </select>
    </label>
  );
}

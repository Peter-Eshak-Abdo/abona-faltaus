"use client";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { WifiOff, BookOpen, Music, BookMarked, Home, RefreshCw, Church, Calendar, ScrollText, Trophy } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

export default function OfflinePage() {
  const t = useTranslations("Offline");
  const [retrying, setRetrying] = useState(false);

  const handleRetry = () => {
    setRetrying(true);
    window.location.reload();
  };

  return (
    <>
      <PageHeader title={t("title")} width="md" />
      <PageShell width="md" className="grid justify-items-center gap-4 text-center">
        <span aria-hidden className="grid size-16 place-items-center rounded-full bg-primary/10 text-primary-readable">
          <WifiOff className="size-7" />
        </span>
        <p className="max-w-md leading-relaxed text-muted-foreground">{t("body")}</p>

        {/* Available Offline Links */}
        <div className="w-full bg-card border border-border rounded-2xl p-4">
          <p className="mb-2 text-sm font-bold text-muted-foreground">
            {t("available")}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { href: "/", label: t("pages.home"), icon: Home },
              { href: "/bible", label: t("pages.bible"), icon: BookOpen },
              { href: "/agpeya", label: t("pages.agpeya"), icon: BookMarked },
              { href: "/prayers", label: t("pages.prayers"), icon: BookMarked },
              { href: "/liturgies", label: t("pages.liturgies"), icon: Church },
              { href: "/tasbeha", label: t("pages.tasbeha"), icon: Music },
              { href: "/readings", label: t("pages.readings"), icon: ScrollText },
              { href: "/synaxarium", label: t("pages.synaxarium"), icon: ScrollText },
              { href: "/al7an", label: t("pages.al7an"), icon: Music },
              { href: "/calendar", label: t("pages.calendar"), icon: Calendar },
              { href: "/exam/individual-questions", label: t("pages.quiz"), icon: Trophy },
            ].map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center min-h-11 gap-2 rounded-xl bg-muted px-3 text-sm font-medium transition-colors hover:bg-secondary"
              >
                <Icon aria-hidden size={16} className="text-primary-readable" />
                {label}
              </Link>
            ))}
          </div>
        </div>

        <Button onClick={handleRetry} disabled={retrying}>
          <RefreshCw aria-hidden className={retrying ? "animate-spin" : ""} />
          {retrying ? t("retrying") : t("retry")}
        </Button>

        <p className="text-sm text-muted-foreground">{t("installTip")}</p>
      </PageShell>
    </>
  );
}

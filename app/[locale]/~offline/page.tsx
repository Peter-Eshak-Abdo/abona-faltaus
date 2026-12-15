"use client";
import { Link } from "@/i18n/navigation";
import { motion } from "framer-motion";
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
    <div
      className="min-h-screen flex flex-col items-center justify-center bg-background text-foreground text-center p-4"
    >
      {/* Ambient Glow */}

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="relative z-10 flex flex-col items-center max-w-md w-full"
      >
        {/* Icon */}
        <motion.div
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ duration: 3, repeat: Infinity }}
          className="w-20 h-20 mb-4 rounded-full bg-muted border border-border flex items-center justify-center shadow-lg"
        >
          <WifiOff aria-hidden size={28} className="text-primary-readable" />
        </motion.div>

        <h1 className="text-xl sm:text-2xl font-bold mb-2 text-foreground">
          {t("title")}
        </h1>
        <p className="text-muted-foreground mb-4 leading-relaxed text-xs sm:text-sm">
          {t("body")}
        </p>

        {/* Available Offline Links */}
        <div className="w-full bg-card border border-border rounded-2xl p-4 mb-4">
          <p className="text-muted-foreground text-xs mb-2 font-semibold">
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
                className="flex items-center gap-2 p-2 bg-muted hover:bg-secondary rounded-xl text-xs font-medium text-foreground transition-all active:scale-95"
              >
                <Icon aria-hidden size={16} className="text-primary-readable" />
                {label}
              </Link>
            ))}
          </div>
        </div>

        {/* Retry button */}
        <button
          type="button"
          onClick={handleRetry}
          disabled={retrying}
          className="flex items-center gap-8 bg-primary hover:opacity-90 text-primary-foreground font-bold px-24 py-12 rounded-full shadow-lg transition-all active:scale-95 disabled:opacity-50"
        >
          <RefreshCw aria-hidden size={16} className={retrying ? "animate-spin" : ""} />
          {retrying ? t("retrying") : t("retry")}
        </button>

        <p className="mt-24 text-muted-foreground text-xs">
          💡 {t("installTip")}
        </p>
      </motion.div>
    </div>
  );
}

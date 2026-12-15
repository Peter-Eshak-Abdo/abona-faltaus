"use client";
import { Link } from "@/i18n/navigation";
import { motion } from "framer-motion";
import { WifiOff, BookOpen, Music, BookMarked, Home, RefreshCw, Church, Calendar, ScrollText, Trophy } from "lucide-react";
import { useState } from "react";

export default function OfflinePage() {
  const [retrying, setRetrying] = useState(false);

  const handleRetry = () => {
    setRetrying(true);
    window.location.reload();
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center bg-background text-foreground text-center p-4"
      dir="rtl"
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
          <WifiOff size={28} className="text-primary-readable" />
        </motion.div>

        <h1 className="text-xl sm:text-2xl font-bold mb-2 text-foreground">
          أنت غير متصل بالإنترنت
        </h1>
        <p className="text-muted-foreground mb-4 leading-relaxed text-xs sm:text-sm">
          لا تقلق: الصفحات الأساسية محفوظة على جهازك وتعمل بدون إنترنت.
        </p>

        {/* Available Offline Links */}
        <div className="w-full bg-card border border-border rounded-2xl p-4 mb-4">
          <p className="text-muted-foreground text-xs mb-2 font-semibold">
            يمكنك الوصول لهذه الصفحات أوفلاين:
          </p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { href: "/", label: "الرئيسية", icon: Home },
              { href: "/bible", label: "الكتاب المقدس", icon: BookOpen },
              { href: "/agpeya", label: "الأجبية", icon: BookMarked },
              { href: "/prayers", label: "الصلوات", icon: BookMarked },
              { href: "/liturgies", label: "القداس", icon: Church },
              { href: "/tasbeha", label: "التسبحة", icon: Music },
              { href: "/readings", label: "القطمارس", icon: ScrollText },
              { href: "/synaxarium", label: "السنكسار", icon: ScrollText },
              { href: "/al7an", label: "الألحان", icon: Music },
              { href: "/calendar", label: "التقويم", icon: Calendar },
              { href: "/exam/individual-questions", label: "مسابقة الفارس", icon: Trophy },
            ].map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-2 p-2 bg-muted hover:bg-secondary rounded-xl text-xs font-medium text-foreground transition-all active:scale-95"
              >
                <Icon size={16} className="text-primary-readable" />
                {label}
              </Link>
            ))}
          </div>
        </div>

        {/* Retry button */}
        <button
          onClick={handleRetry}
          disabled={retrying}
          className="flex items-center gap-8 bg-primary hover:opacity-90 text-primary-foreground font-bold px-24 py-12 rounded-full shadow-lg transition-all active:scale-95 disabled:opacity-50"
        >
          <RefreshCw size={16} className={retrying ? "animate-spin" : ""} />
          {retrying ? "جاري الاتصال..." : "إعادة المحاولة"}
        </button>

        <p className="mt-24 text-muted-foreground text-xs">
          💡 للاستفادة من التطبيق أوفلاين بشكل كامل، قم بتثبيته كـ PWA على جهازك
        </p>
      </motion.div>
    </div>
  );
}

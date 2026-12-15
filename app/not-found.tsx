"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import { motion } from "framer-motion";
import { FaHome, FaArrowRight } from "react-icons/fa";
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
    <main className="min-h-screen flex flex-col justify-center items-center p-4 bg-linear-to-b from-blue-50 to-white overflow-hidden relative">

      {/* خلفية زخرفية خفيفة */}
      <div className="absolute top-0 left-0 w-full h-full opacity-30 pointer-events-none">
        <div className="absolute top-10 right-10 w-72 h-72 bg-purple-300 rounded-full blur-3xl mix-blend-multiply animate-blob"></div>
        <div className="absolute bottom-10 left-10 w-72 h-72 bg-blue-300 rounded-full blur-3xl mix-blend-multiply animate-blob animation-delay-2000"></div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="bg-white/60 backdrop-blur-md p-4 rounded-3xl shadow-2xl border border-white/50 w-full max-w-lg text-center relative z-10"
      >
        {/* أنيميشن رقم 404 يهتز */}
        <motion.h1
          className="text-8xl font-black text-transparent bg-clip-text bg-linear-to-r from-blue-600 to-purple-600 mb-4"
          animate={{ rotate: [0, -5, 5, -5, 0] }}
          transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
        >
          404
        </motion.h1>

        <h2 className="text-2xl font-bold text-gray-800 mb-4">{t.title}</h2>
        <p className="text-gray-600 mb-6">{t.body}</p>

        {/* الصورة تطفو لأعلى وأسفل */}
        <motion.div
          className="flex justify-center mb-4"
          animate={{ y: [0, -15, 0] }}
          transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
        >
          <Image
            src="/images/IMG-20240512-WA0001.jpg"
            alt="404 Image"
            width={300}
            height={350}
            loading="eager"
            className="rounded-2xl shadow-lg object-cover max-h-[250px]"
          />
        </motion.div>

        <div className="flex flex-col sm:flex-row justify-center gap-4">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              if (typeof window !== "undefined" && window.history.length > 1) {
                router.back();
              } else {
                router.push(home);
              }
            }}
            className="flex items-center justify-center gap-8 bg-gray-100 hover:bg-gray-200 text-gray-800 p-4 rounded-xl font-medium transition-colors"
          >
            <FaArrowRight aria-hidden className="ltr:rotate-180" />
            {t.back}
          </motion.button>

          <Link href={home}>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="flex items-center justify-center gap-8 bg-linear-to-r from-blue-600 to-purple-600 text-white p-4 rounded-xl font-medium shadow-lg shadow-blue-500/30 w-full sm:w-auto"
            >
              <FaHome />
              {t.home}
            </motion.button>
          </Link>
        </div>
      </motion.div>
    </main>
      </body>
    </html>
  );
}

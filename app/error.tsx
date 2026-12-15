"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { homeHref, localeFromPath } from "@/lib/url-locale";
import { motion } from "framer-motion";
import { FaRedo, FaExclamationTriangle } from "react-icons/fa";

const TEXT = {
  ar: {
    title: "حدث خطأ غير متوقع!",
    body: "نعتذر عن هذا العطل. قد تكون مشكلة مؤقتة في الاتصال أو في السيرفر.",
    verse: "وَنَحْنُ نَعْلَمُ أَنَّ كُلَّ الأَشْيَاءِ تَعْمَلُ مَعًا لِلْخَيْرِ لِلَّذِينَ يُحِبُّونَ اللهَ",
    retry: "حاول مرة أخرى",
    home: "أو العودة للصفحة الرئيسية",
  },
  en: {
    title: "Something went wrong",
    body: "We are sorry. It may be a temporary connection or server problem.",
    verse: "And we know that all things work together for good to them that love God",
    retry: "Try again",
    home: "or go back to the home page",
  },
} as const;

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const pathname = usePathname();
  const locale = localeFromPath(pathname);
  const t = TEXT[locale];
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="min-h-screen flex flex-col justify-center items-center p-4 bg-red-50/50">

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white p-4 rounded-3xl shadow-xl border border-red-100 max-w-md w-full text-center"
      >
        <motion.div
          className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4 text-red-500 text-4xl"
          initial={{ scale: 0 }}
          animate={{ scale: 1, rotate: [0, 10, -10, 0] }}
          transition={{ type: "spring", stiffness: 200, delay: 0.2 }}
        >
          <FaExclamationTriangle />
        </motion.div>

        <h2 className="text-2xl font-bold text-gray-900 mb-4">{t.title}</h2>

        <p className="text-gray-500 mb-4 leading-relaxed">
          {t.body}
        </p>

        <div className="bg-gray-50 p-4 rounded-xl mb-4 border border-gray-100">
          <p className="text-sm text-gray-600 italic font-serif">
            "وَنَحْنُ نَعْلَمُ أَنَّ كُلَّ الأَشْيَاءِ تَعْمَلُ مَعًا لِلْخَيْرِ لِلَّذِينَ يُحِبُّونَ اللهَ"
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={
              () => reset()
            }
            className="w-full flex items-center justify-center gap-8 bg-red-600 hover:bg-red-700 text-white p-4 rounded-xl font-bold transition-colors shadow-lg shadow-red-500/20"
          >
            <FaRedo />
            {t.retry}
          </motion.button>

          <button
            onClick={() => window.location.href = homeHref(pathname)}
            className="text-gray-500 hover:text-gray-800 text-sm mt-4 underline decoration-gray-300 underline-offset-4"
          >
            {t.home}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

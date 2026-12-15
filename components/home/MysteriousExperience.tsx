"use client";
import { useTranslations } from "next-intl";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Flame, Compass, X, Sparkles, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { useStoredState } from "@/lib/use-stored-state";
import { egyptIsoDate } from "@/lib/egypt-date";
import { useModalA11y } from "@/lib/use-modal-a11y";

export function MysteriousExperience() {
  const tx = useTranslations("Cell");
  const [activeTab, setActiveTab] = useState<"candle" | "ephemeral" | "compass" | null>(null);
  const compassRef = useModalA11y(() => setActiveTab(null), tx("prayerCompass"));
  const ephemeralRef = useModalA11y(() => setActiveTab(null), tx("fadingMessage"));
  const candleRef = useModalA11y(() => setActiveTab(null), tx("prayerCandle"));
  const [candlePos, setCandlePos] = useState({ x: 150, y: 150 });
  const [ephemeralTimer, setEphemeralTimer] = useState<number | null>(null);
  const [activeUsers, setActiveUsers] = useState(1);
  const candleBoxRef = useRef<HTMLDivElement>(null);

  // تأثير الرسالة المتلاشية (Ephemeral Message): تُقرأ مرة واحدة في اليوم
  const todayKey = `ephemeral_read_${egyptIsoDate()}`;
  const [ephemeralHidden, setEphemeralHidden] = useStoredState<boolean>(todayKey, false);

  const startEphemeralExperience = () => {
    setActiveTab("ephemeral");
    setEphemeralTimer(15);

    let left = 15;
    const timer = setInterval(() => {
      left -= 1;
      setEphemeralTimer(Math.max(0, left));
      if (left <= 0) {
        clearInterval(timer);
        setEphemeralHidden(true);
      }
    }, 1000);
  };

  // محاكاة المستخدمين النشطين للبخور
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveUsers(Math.floor(Math.random() * 8) + 3);
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!candleBoxRef.current) return;
    const rect = candleBoxRef.current.getBoundingClientRect();
    setCandlePos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!candleBoxRef.current || !e.touches[0]) return;
    const rect = candleBoxRef.current.getBoundingClientRect();
    setCandlePos({
      x: e.touches[0].clientX - rect.left,
      y: e.touches[0].clientY - rect.top,
    });
  };

  return (
    <>
      {/* 1. المبخرة التفاعلية العائمة (The Digital Censer) وبوصلة الصلاة */}
      <div className="fixed bottom-4 right-4 z-40 flex flex-col items-center gap-2 pointer-events-auto">
        {/* المبخرة */}
        <div className="relative group flex items-center justify-center">
          {/* تصاعد البخور بناء على المستخدمين النشطين */}
          <div className="absolute -top-4 flex flex-col items-center pointer-events-none">
            {Array.from({ length: Math.min(activeUsers, 5) }).map((_, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0.8, y: 0, scale: 0.5 }}
                animate={{
                  opacity: [0.7, 0.4, 0],
                  y: -35 - i * 10,
                  scale: [0.6, 1.4, 2],
                  x: [0, (i % 2 === 0 ? 8 : -8), 0],
                }}
                transition={{
                  repeat: Infinity,
                  duration: 2.5 + i * 0.4,
                  ease: "easeInOut",
                  delay: i * 0.5,
                }}
                className="w-16 h-16 rounded-full bg-white/40 blur-xs absolute"
              />
            ))}
          </div>

          <button
            onClick={() => setActiveTab("candle")}
            title={tx("censerTitle", { count: activeUsers })}
            className="w-12 h-12 rounded-full bg-amber-900/80 dark:bg-amber-800/90 border-2 border-amber-400 text-amber-200 flex items-center justify-center shadow-2xl hover:scale-110 active:scale-95 transition backdrop-blur-md"
          >
            <Flame className="w-8 h-8 text-amber-300 animate-pulse" />
          </button>
          <span className="absolute -bottom-20 text-[10px] font-bold text-amber-400 bg-black/70 px-2 rounded-full whitespace-nowrap opacity-0 group-hover:opacity-100 transition">
            {tx("onlineCount", { count: activeUsers })}
          </span>
        </div>

        {/* بوصلة الصلاة (Spiritual Compass) */}
        <button
          onClick={() => setActiveTab("compass")}
          title={tx("prayerCompassAndVerseOfThe")}
          className="w-12 h-12 rounded-full bg-zinc-900/80 dark:bg-zinc-800/90 border border-amber-500/50 text-amber-400 flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition backdrop-blur-md"
        >
          <Compass className="w-8 h-8 animate-spin-slow" />
        </button>

        {/* تدريب الرسائل المتلاشية اليومية */}
        {!ephemeralHidden && (
          <button
            onClick={startEphemeralExperience}
            title={tx("theCellSDailyFadingMessage")}
            className="w-12 h-12 rounded-full bg-rose-950/80 border border-rose-500 text-rose-300 flex items-center justify-center shadow-lg hover:scale-105 transition animate-bounce"
          >
            <Sparkles className="w-8 h-8" />
          </button>
        )}
      </div>

      {/* 2. مودال تأثير القلاية المظلمة (Candlelight Reveal) */}
      <AnimatePresence>
        {activeTab === "candle" && (
          <div ref={candleRef} className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-2 select-none">
            <div className="absolute top-4 right-4 flex items-center gap-2 z-50">
              <span className="text-xs text-amber-300 font-serif">{tx("moveYourFingerOrTheMouse")}</span>
              <button
                onClick={() => setActiveTab(null)}
                className="w-8 h-8 rounded-full bg-zinc-800 text-white flex items-center justify-center hover:bg-zinc-700"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div
              ref={candleBoxRef}
              onMouseMove={handleMouseMove}
              onTouchMove={handleTouchMove}
              className="relative w-full max-w-lg h-64 rounded-2xl overflow-hidden border border-amber-900/40 bg-black cursor-none flex items-center justify-center p-4 text-center shadow-xl"
            >
              {/* النص المخفي الذي يظهر فقط بنور الشمعة */}
              <div
                className="absolute inset-0 p-4 flex flex-col items-center justify-center text-amber-100 font-serif transition-opacity"
                style={{
                  maskImage: `radial-gradient(circle 120px at ${candlePos.x}px ${candlePos.y}px, black 0%, transparent 100%)`,
                  WebkitMaskImage: `radial-gradient(circle 120px at ${candlePos.x}px ${candlePos.y}px, black 0%, transparent 100%)`,
                }}
              >
                <p lang="ar" dir="rtl" className="text-2xl font-bold leading-loose text-amber-200">
                  «كُن مطمئناً جداً جداً، ولا تُفكر في الأمر كثيراً، بل دع الأمر لمن بيده الأمر»
                </p>
                <span className="text-sm font-bold text-amber-400 mt-4 block">
                  {tx("stPopeKyrillosVI")}
                </span>
              </div>

              {/* لهب الشمعة الذي يتحرك مع المؤشر */}
              <div
                className="absolute pointer-events-none transform -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
                style={{ left: `${candlePos.x}px`, top: `${candlePos.y}px` }}
              >
                <div className="w-12 h-12 rounded-full bg-amber-500/30 blur-md animate-pulse" />
                <Flame className="w-8 h-8 text-amber-400 drop-shadow-[0_0_15px_#f59e0b] -mt-2" />
              </div>

              {/* عتمة البداية للمساعدة */}
              <p className="text-[11px] text-zinc-600 pointer-events-none">
                {tx("enterTheQuietOfTheCell")}
              </p>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* 3. مودال الرسالة المتلاشية (Ephemeral Message) */}
      <AnimatePresence>
        {activeTab === "ephemeral" && (
          <div ref={ephemeralRef} className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-md w-full bg-zinc-950 border border-amber-800/60 rounded-3xl p-4 text-center space-y-4 shadow-2xl relative overflow-hidden"
            >
              {/* شريط تلاشي الوقت */}
              <div className="w-full bg-zinc-800 h-6 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: "100%" }}
                  animate={{ width: "0%" }}
                  transition={{ duration: 15, ease: "linear" }}
                  className="bg-rose-500 h-full"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-amber-500">
                <span className="flex items-center gap-4">
                  <EyeOff className="w-8 h-8" />
                  {tx("todaySMessageWillNotAppear")}
                </span>
                <span className="font-bold font-mono text-rose-400">{tx("seconds", { count: ephemeralTimer ?? 0 })}</span>
              </div>

              {ephemeralTimer && ephemeralTimer > 0 ? (
                <motion.div
                  animate={{ opacity: ephemeralTimer <= 3 ? 0.3 : 1 }}
                  transition={{ duration: 1 }}
                  className="py-4 space-y-2"
                >
                  <p lang="ar" dir="rtl" className="text-xl font-bold text-amber-100 leading-relaxed font-serif">
                    «صمتك في وقت الغضب صلاة، واحتمالك لأخيك إكليل لا يذبل.»
                  </p>
                  <p className="text-xs text-zinc-400">
                    {tx("todaySPracticeSpendAMinute")}
                  </p>
                </motion.div>
              ) : (
                <div className="py-4 text-zinc-500">
                  <p className="text-sm">{tx("theMessageHasFadedKeepIt")}</p>
                  <Button onClick={() => setActiveTab(null)} className="mt-4 rounded-xl text-xs">
                    {tx("close")}
                  </Button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 4. مودال بوصلة الصلاة (Spiritual Compass) */}
      <AnimatePresence>
        {activeTab === "compass" && (
          <div ref={compassRef} className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4">
            <motion.div
              initial={{ y: 100, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 100, opacity: 0 }}
              className="bg-zinc-900 border border-amber-900/40 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-4 shadow-2xl space-y-2"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                <div className="flex items-center gap-2">
                  <Compass className="w-8 h-8 text-amber-400" />
                  <h3 className="text-base font-bold text-amber-200">{tx("prayerForThisHour")}</h3>
                </div>
                <button onClick={() => setActiveTab(null)} className="text-zinc-400 hover:text-white">
                  <X className="w-8 h-8" />
                </button>
              </div>

              <div className="bg-amber-950/30 border border-amber-800/30 rounded-2xl p-4 text-center space-y-2">
                <span className="text-xs font-bold text-amber-400 uppercase tracking-widest">
                  {tx("suggestedHourNow")}
                </span>
                <p lang="ar" dir="rtl" className="text-sm text-zinc-200 leading-relaxed font-serif">
                  «ارْفَعُوا أَيْدِيَكُمْ نَحْوَ الْقُدْسِ، وَبَارِكُوا الرَّبَّ» (مز 134: 2)
                </p>
                <div className="pt-2 flex justify-center gap-8">
                  <Button asChild size="sm" className="bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs">
                    <Link href="/agpeya">{tx("openTheAgpeya")}</Link>
                  </Button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

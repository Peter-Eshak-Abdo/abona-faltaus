"use client";
import { useTranslations } from "next-intl";
import type { ElementType } from "react";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Church,
  BookOpen,
  FileText,
  X,
  ChevronRight,
  ChevronLeft,
  Check,
  HeartHandshake,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIsClient } from "@/lib/use-stored-state";

interface Step {
  title: string;
  subtitle: string;
  desc: string;
  icon: ElementType;
  color: string;
  highlightAction: string;
}

const SERVANT_TOUR_STEPS = (tx: (key: string) => string): Step[] => ([
  {
    title: tx("welcomeServantOfChristToAbouna"),
    subtitle: tx("anOrthodoxCompanionForChurchService"),
    desc: tx("everythingYouNeedForPreparingServing"),
    icon: Church,
    color: "from-amber-600 to-yellow-500",
    highlightAction: tx("aQuickTourOfTheMain"),
  },
  {
    title: tx("n1LessonNotesAndSlideMaker"),
    subtitle: tx("prepareSundaySchoolLessonsSermonsAnd"),
    desc: tx("prepareLessonsAndCreatePowerPointPPTX"),
    icon: FileText,
    color: "from-teal-600 to-emerald-500",
    highlightAction: tx("savePreparationTimeAndKeepPatristic"),
  },
  {
    title: tx("n2AnonymousQuestionsBox"),
    subtitle: tx("receiveYoungPeopleSQuestionsPrivately"),
    desc: tx("createYourOwnLinkAndShare"),
    icon: HeartHandshake,
    color: "from-rose-600 to-pink-500",
    highlightAction: tx("openSpiritualConversationsAndBuildTrust"),
  },
  {
    title: tx("n3OrthodoxIconGenerator"),
    subtitle: tx("copticIconsInTheChurchS"),
    desc: tx("inspiredByTheIsaacFanousSchool"),
    icon: Sparkles,
    color: "from-amber-500 to-orange-600",
    highlightAction: tx("cleanHighQualityIcons"),
  },
  {
    title: tx("n4LiturgicalLibrarySynaxariumHymnsBible"),
    subtitle: tx("todaySReadingsAlsoWithoutInternet"),
    desc: tx("readTheDailySynaxariumAndThe"),
    icon: BookOpen,
    color: "from-blue-600 to-indigo-600",
    highlightAction: tx("installItAsAnAppOn"),
  },
]);

const ONBOARDING_STORAGE_KEY = "servant_onboarding_completed_v1";

export default function ServantOnboardingTour() {
  const tx = useTranslations("Tour");
  const steps = SERVANT_TOUR_STEPS(tx);
  const [isOpen, setIsOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  // First visit: invite (highlighted launcher with its label) instead of opening a full-screen modal over
  // the page. The modal used to open by itself 1.8 s after load, covering the content (and becoming
  // the page's Largest Contentful Paint, ~3.5 s on mobile).
  const isClient = useIsClient();
  const [opened, setOpened] = useState(false);
  const invite = isClient && !opened && !localStorage.getItem(ONBOARDING_STORAGE_KEY);

  const handleComplete = () => {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, "true");
    setIsOpen(false);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        handleComplete();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      handleComplete();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const handleOpenManually = () => {
    setCurrentStep(0);
    setOpened(true);
    setIsOpen(true);
  };

  const step = steps[currentStep];
  const StepIcon = step.icon;

  return (
    <>
      {/* زر عائم أو استدعاء يدوي لدليل الخادم */}
      <button
        type="button"
        onClick={handleOpenManually}
        aria-label={tx("guideForServants")}
        className={`fixed bottom-4 left-4 z-40 pointer-events-auto bg-amber-700 hover:bg-amber-800 text-white p-2.5 sm:px-4 sm:py-2 rounded-full shadow-2xl flex items-center gap-2 text-xs font-bold transition hover:scale-105 border border-amber-400/40 ${invite ? "px-4 py-2 ring-4 ring-amber-400/50 motion-safe:animate-pulse" : ""}`}
        title={tx("guideForServants")}
      >
        <Sparkles className="w-5 h-5 text-yellow-300 animate-spin-slow" />
        <span className={invite ? "inline" : "hidden sm:inline"}>{invite ? tx("quickTour") : tx("servantSGuide")}</span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                handleComplete();
              }
            }}
            className="fixed inset-0 z-50 pointer-events-auto flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-md cursor-pointer"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.92, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 20 }}
              transition={{ duration: 0.3 }}
              className="relative w-full max-w-xl bg-stone-900 border border-amber-500/30 rounded-3xl overflow-hidden shadow-[0_0_50px_rgba(251,191,36,0.2)] flex flex-col text-stone-100 cursor-default pointer-events-auto"
            >
              {/* Top Accent Gradient Header */}
              <div className={`p-2 sm:p-4 bg-linear-to-r ${step.color} relative flex items-center justify-between text-white shadow-md`}>
                <div className="flex items-center gap-2">
                  <div className="w-12 h-12 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center shadow-inner">
                    <StepIcon className="w-8 h-8 text-white" />
                  </div>
                  <div>
                    <span className="text-[20px] font-bold uppercase tracking-wider bg-black/20 px-2 py-1 rounded-full">
                      {tx("stepOf", { n: currentStep + 1, total: steps.length })}
                    </span>
                  </div>
                </div>

                <button
                  onClick={handleComplete}
                  className="p-2 rounded-full hover:bg-black/20 text-white/80 hover:text-white transition"
                  title={tx("closeTheGuide")}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body Content with Animation */}
              <div className="p-2 sm:p-4 space-y-2 overflow-y-auto max-h-[60vh]">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentStep}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.25 }}
                    className="space-y-2 text-right"
                  >
                    <h2 className="text-2xl sm:text-2xl font-bold text-amber-200 leading-snug">
                      {step.title}
                    </h2>
                    <p className="text-lg sm:text-lg font-semibold text-amber-400/90">
                      {step.subtitle}
                    </p>
                    <p className="text-lg sm:text-lg text-stone-300 leading-relaxed pt-2 font-sans">
                      {step.desc}
                    </p>

                    <div className="mt-2 p-2 rounded-2xl bg-amber-950/40 border border-amber-500/20 text-lg text-amber-200 flex items-center gap-2 font-medium">
                      <Sparkles className="w-8 h-8 text-amber-400 shrink-0" />
                      <span>{step.highlightAction}</span>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Footer navigation */}
              <div className="p-2 border-t border-stone-800 bg-stone-950/60 flex items-center justify-between gap-2">
                {/* Step Indicators (Dots) */}
                <div className="flex items-center gap-1">
                  {steps.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setCurrentStep(idx)}
                      aria-label={tx("stepOf", { n: idx + 1, total: steps.length })}
                      aria-current={currentStep === idx ? "step" : undefined}
                      className="group flex h-11 items-center px-0.5"
                    >
                      <span
                        className={`block h-1.5 rounded-full transition-all ${
                          currentStep === idx ? "w-16 bg-amber-400" : "w-6 bg-stone-700 group-hover:bg-stone-500"
                        }`}
                      />
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {currentStep > 0 && (
                    <Button
                      onClick={handlePrev}
                      variant="ghost"
                      className="rounded-xl bg-linear-to-r text-xs from-stone-500 to-stone-600 hover:from-stone-400 hover:to-stone-500 text-stone-400 hover:text-500 w-28"
                    >
                      <ChevronRight className="ltr:rotate-180 w-4 h-6" />
                      <span>{tx("previous")}</span>
                    </Button>
                  )}

                  <Button
                    onClick={handleNext}
                    className="bg-linear-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-bold rounded-xl text-xs shadow-md flex items-center gap-1 w-28"
                  >
                    {currentStep === steps.length - 1 ? (
                      <>
                        <Check className="w-4 h-6" />
                        <span>{tx("startNow")}</span>
                      </>
                    ) : (
                      <>
                        <span>{tx("next")}</span>
                        <ChevronLeft className="ltr:rotate-180 w-4 h-6" />
                      </>
                    )}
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

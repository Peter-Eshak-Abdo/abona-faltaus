"use client";
import { AI_TIMEOUT_MS, fetchWithTimeout } from "@/lib/fetch-timeout";
import { labelFor } from "@/lib/labels";
import { dateLocale } from "@/lib/date-locale";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Image as ImageIcon,
  Loader2,
  Eye,
  Sliders,
  Layers,
  CheckCircle2,
  BookOpen,
} from "lucide-react";
import BackButton from "@/components/navigation/BackButton";
import { toast } from "sonner";
import {
  ICON_STYLES,
  QUICK_SUGGESTIONS,
  CANONICAL_COPTIC_RULES,
  IconStyleType,
  AspectRatioType,
} from "@/lib/orthodox-prompts";
import { COPTIC_SAINTS_REGISTRY } from "@/lib/coptic-saints-database";
import IconStyleCard from "./IconStyleCard";
import IconGalleryModal, { GeneratedIconItem } from "./IconGalleryModal";
import { errorMessage, serverMessage } from "@/lib/error-message";
import OfflineAiNotice from "@/components/OfflineAiNotice";
import { useOnlineStatus } from "@/lib/use-stored-state";

const RATIOS = (tx: (key: string) => string): { id: AspectRatioType; label: string; desc: string }[] => ([
  { id: "1:1", label: tx("square11"), desc: tx("standardIcon") },
  { id: "3:4", label: tx("portrait34"), desc: tx("wallIcon") },
  { id: "9:16", label: tx("fullScreen916"), desc: tx("phoneWallpaperAndStories") },
  { id: "16:9", label: tx("wide169"), desc: tx("panoramicMural") },
]);

const LOADING_STAGES = (tx: (key: string) => string) => ([
  { text: tx("checkingTheSynaxariumAndIconRules"), icon: "📜", progress: 20 },
  { text: tx("findingTheCopticLetteringAndColours"), icon: "✨", progress: 45 },
  { text: tx("applyingTheIsaacFanousStyle"), icon: "🎨", progress: 70 },
  { text: tx("addingLightAndWritingTheMeditation"), icon: "🕊️", progress: 92 },
]);

const SPIRITUAL_MEDITATIONS = (tx: (key: string) => string) => ([
  tx("verse1"),
  tx("verse2"),
  tx("verse3"),
  tx("verse4"),
  tx("theCopticIconIsAWindow"),
]);

const LOCAL_STORAGE_KEY = "orthodox_generated_icons_v1";

export default function IconGeneratorClient() {
  const tx = useTranslations("Icons");
  const locale = useLocale();
  const online = useOnlineStatus();
  const [prompt, setPrompt] = useState("");
  const [selectedStyle, setSelectedStyle] = useState<IconStyleType>("coptic");
  const [aspectRatio, setAspectRatio] = useState<AspectRatioType>("1:1");
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingStageIdx, setLoadingStageIdx] = useState(0);
  const [spiritualQuoteIdx, setSpiritualQuoteIdx] = useState(0);
  const [currentIcon, setCurrentIcon] = useState<GeneratedIconItem | null>(null);
  const [gallery, setGallery] = useState<GeneratedIconItem[]>([]);
  const [modalIcon, setModalIcon] = useState<GeneratedIconItem | null>(null);
  const [activeTab, setActiveTab] = useState<"create" | "gallery">("create");

  // تحميل المعرض المحفوظ في LocalStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        setGallery(JSON.parse(saved));
      }
    } catch (e) {
      console.warn("Error loading cached icons:", e);
    }

  }, []);

  // محاكاة مراحل التحميل والأقوال الروحية أثناء التوليد
  useEffect(() => {
    let stageInterval: NodeJS.Timeout;
    let quoteInterval: NodeJS.Timeout;

    if (isGenerating) {
      setLoadingStageIdx(0);
      setSpiritualQuoteIdx(0);

      stageInterval = setInterval(() => {
        setLoadingStageIdx((prev) => (prev + 1) % LOADING_STAGES(tx).length);
      }, 3500);

      quoteInterval = setInterval(() => {
        setSpiritualQuoteIdx((prev) => (prev + 1) % SPIRITUAL_MEDITATIONS(tx).length);
      }, 4500);
    }

    return () => {
      clearInterval(stageInterval);
      clearInterval(quoteInterval);
    };
  }, [isGenerating, tx]);

  const saveToGallery = useCallback((newItem: GeneratedIconItem) => {
    setGallery((prev) => {
      const updated = [newItem, ...prev.filter((item) => item.id !== newItem.id)];
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated.slice(0, 40)));
      } catch (e) {
        console.warn("Failed saving icon to localStorage:", e);
      }
      return updated;
    });
  }, []);

  const handleGenerate = async (customPrompt?: string, customStyle?: IconStyleType) => {
    const textToGenerate = (customPrompt || prompt).trim();
    const styleToUse = customStyle || selectedStyle;

    if (!textToGenerate) {
      toast.error(tx("pleaseDescribeTheIconFirst"));
      return;
    }

    if (isGenerating) return;

    setIsGenerating(true);
    const toastId = toast.loading(tx("paintingTheIcon"));

    try {
      const res = await fetchWithTimeout("/api/generate-icon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: textToGenerate,
          style: styleToUse,
          aspectRatio,
        }),
      }, AI_TIMEOUT_MS);

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || tx("theIconCouldNotBeCreated"));
      }

      const newIcon: GeneratedIconItem = {
        id: Date.now().toString(),
        imageUrl: data.imageUrl,
        prompt: data.prompt,
        style: data.style,
        styleTitle: data.styleTitle,
        aspectRatio: data.aspectRatio,
        theologicalInsight: data.theologicalInsight,
        copticInscription: data.copticInscription,
        createdAt: data.createdAt || new Date().toISOString(),
        isFavorite: false,
      };

      setCurrentIcon(newIcon);
      saveToGallery(newIcon);
      toast.success(tx("theIconAndItsMeditationAre"), { id: toastId });
    } catch (err) {
      console.error("Generation error:", err);
      toast.error(serverMessage(errorMessage(err), tx("somethingWentWrongPleaseTryAgain")), { id: toastId });
    } finally {
      setIsGenerating(false);
    }
  };

  const toggleFavorite = (id: string) => {
    setGallery((prev) => {
      const updated = prev.map((item) =>
        item.id === id ? { ...item, isFavorite: !item.isFavorite } : item
      );
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
    if (modalIcon && modalIcon.id === id) {
      setModalIcon((prev) => (prev ? { ...prev, isFavorite: !prev.isFavorite } : null));
    }
    if (currentIcon && currentIcon.id === id) {
      setCurrentIcon((prev) => (prev ? { ...prev, isFavorite: !prev.isFavorite } : null));
    }
    toast.success(tx("favouritesUpdated"));
  };

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 relative overflow-x-hidden">
      {/* Background Ambience & Coptic Golden Dust */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-40 right-1/4 w-96 h-96 bg-amber-600/10 rounded-full blur-3xl" />
        <div className="absolute top-1/3 -left-40 w-96 h-96 bg-yellow-600/10 rounded-full blur-3xl" />
        <div className="absolute bottom-8 right-8 w-80 h-80 bg-red-950/20 rounded-full blur-3xl" />
      </div>

      {/* Header */}
      <header className="sticky top-0 z-40 bg-stone-950/85 backdrop-blur-xl border-b border-amber-500/20 px-4 md:px-6 py-2 flex items-center justify-between shadow-2xl">
        <div className="flex items-center gap-2">
          <BackButton
            className="p-2 rounded-full bg-stone-900 border border-amber-500/20 hover:bg-stone-800 text-amber-300 transition-all shadow-md flex items-center justify-center"
            iconSize={16}
            title={tx("backToThePreviousPage")}
          />
          <div>
            <h1 className="text-lg md:text-xl font-bold bg-linear-to-r from-amber-200 via-yellow-400 to-amber-500 bg-clip-text text-transparent flex items-center gap-2 font-serif">
              <Sparkles className="text-amber-400 animate-pulse" size={20} />
              {tx("copticOrthodoxIconGenerator")}
            </h1>
            <p className="text-xs text-amber-200/60 font-sans hidden sm:block">
              {tx("inTheStyleOfTheIsaac")}
            </p>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center gap-1 bg-stone-900/90 p-1 rounded-2xl border border-stone-800">
          <button
            onClick={() => setActiveTab("create")}
            className={`px-0.5 py-0.25 rounded-xl text-xs md:text-sm font-bold transition-all flex items-center gap-0.25 ${
              activeTab === "create"
                ? "bg-amber-500 text-stone-950 shadow-md"
                : "text-stone-400 hover:text-stone-200"
            }`}
          >
            <Sparkles size={14} />
            <span>{tx("generation")}</span>
          </button>
          <button
            onClick={() => setActiveTab("gallery")}
            className={`px-0.5 py-0.25 rounded-xl text-xs md:text-sm font-bold transition-all flex items-center gap-0.25 ${
              activeTab === "gallery"
                ? "bg-amber-500 text-stone-950 shadow-md"
                : "text-stone-400 hover:text-stone-200"
            }`}
          >
            <ImageIcon size={14} />
            <span>{tx("galleryN", { count: gallery.length })}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div data-page-main className="relative z-10 max-w-7xl mx-auto px-4 md:px-6 py-4">
        <AnimatePresence mode="wait">
          {activeTab === "create" ? (
            <motion.div
              key="create-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
            >
              {/* Left Column (Controls & Inputs) - 7 cols */}
              <div className="lg:col-span-7 flex flex-col gap-4">
                {/* 1. Input Box */}
                <div className="bg-stone-900/70 border border-amber-500/20 rounded-3xl p-4 backdrop-blur-md shadow-xl">
                  <label className="text-sm font-bold text-amber-200 mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <span className="w-8 h-8 rounded-full bg-amber-400" />
                      {tx("describeTheIconOrNameThe")}
                    </span>
                    <span className="text-xs text-amber-300/60 font-normal">
                      {tx("searchesTheCopticSynaxarium")}
                    </span>
                  </label>
                  <div className="relative">
                    <textarea
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder={tx("nameASaintOrSceneE")}
                      rows={3}
                      className="w-full bg-stone-950/80 border border-stone-700/70 focus:border-amber-400 rounded-2xl p-2 text-sm md:text-base text-stone-100 placeholder-stone-500 focus:outline-none transition-all resize-none shadow-inner"
                      disabled={isGenerating}
                    />
                  </div>

                  {/* Fast Saint Quick Selection Chips */}
                  <div className="mt-2">
                    <span className="text-[11px] text-amber-300/70 font-semibold mb-1 block">
                      {tx("quickChoiceOfSaints")}
                    </span>
                    <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pr-2">
                      {COPTIC_SAINTS_REGISTRY.map((saint) => (
                        <button
                          key={saint.id}
                          type="button"
                          onClick={() => {
                            setPrompt(saint.arabicName);
                            setSelectedStyle("coptic");
                          }}
                          className="text-[11px] px-2 py-1 rounded-xl bg-stone-800/80 hover:bg-amber-500/20 hover:border-amber-400/50 text-stone-300 hover:text-amber-200 border border-stone-700/60 transition-all flex items-center gap-1"
                        >
                          <span>{locale === "ar" ? saint.arabicName.split(" ").slice(0, 2).join(" ") : labelFor(saint.arabicName, locale)}</span>
                          <span className="text-[9px] text-amber-400 font-mono bg-amber-950/60 px-1 py-1 rounded">
                            <span lang="cop" dir="ltr" className="font-coptic">{saint.copticTitleInscription}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Aspect Ratio Selector */}
                  <div className="mt-4 pt-2 border-t border-white/5 flex flex-wrap items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-stone-400 flex items-center gap-1">
                      <Sliders size={13} />
                      {tx("aspectRatio")}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {RATIOS(tx).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setAspectRatio(r.id)}
                          className={`px-0.5 py-0.25 text-xs rounded-xl font-medium transition-all ${
                            aspectRatio === r.id
                              ? "bg-amber-400 text-stone-950 font-bold shadow-sm"
                              : "bg-stone-800/80 text-stone-400 hover:text-stone-200 hover:bg-stone-800"
                          }`}
                          title={r.desc}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Generate Button */}
                  <OfflineAiNotice className="mt-2" />
                  <button
                    onClick={() => handleGenerate()}
                    disabled={isGenerating || !prompt.trim() || !online}
                    className={`mt-1 w-full py-0.5 px-0.5 rounded-2xl font-bold text-base flex items-center justify-center gap-0.25 shadow-xl transition-all ${
                      isGenerating || !prompt.trim()
                        ? "bg-stone-800 text-stone-500 cursor-not-allowed border border-stone-700"
                        : "bg-linear-to-r from-amber-400 via-yellow-400 to-amber-500 text-stone-950 hover:shadow-[0_0_30px_rgba(251,191,36,0.35)] hover:scale-[1.01] active:scale-[0.99]"
                    }`}
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="animate-spin text-amber-950" size={20} />
                        <span>{tx("painting")}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={20} />
                        <span>{tx("createTheIcon")}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* 2. Select Style */}
                <div>
                  <div className="flex items-center justify-between mb-2 px-2">
                    <h2 className="text-sm font-bold text-amber-200 flex items-center gap-1">
                      <Layers size={16} className="text-amber-400" />
                      {tx("chooseTheIconographicStyle")}
                    </h2>
                    <span className="text-xs text-amber-300/60">{tx("n3ClassicalStyles")}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {Object.values(ICON_STYLES).map((styleDef) => (
                      <IconStyleCard
                        key={styleDef.id}
                        styleDef={styleDef}
                        isSelected={selectedStyle === styleDef.id}
                        onSelect={(id) => setSelectedStyle(id)}
                      />
                    ))}
                  </div>
                </div>

                {/* 3. Quick Suggestions */}
                <div className="bg-stone-900/40 border border-white/5 rounded-3xl p-4 backdrop-blur-md">
                  <h3 className="text-xs font-bold text-amber-300/80 mb-2 flex items-center gap-1">
                    <BookOpen size={14} className="text-amber-400" />
                    {tx("wellKnownScenesAndIcons")}
                  </h3>
                  <div className="flex flex-wrap gap-1">
                    {QUICK_SUGGESTIONS.map((item, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          setPrompt(item.arabicPrompt);
                          setSelectedStyle(item.style);
                        }}
                        className="text-xs bg-stone-800/70 hover:bg-amber-950/40 hover:border-amber-500/40 text-stone-300 hover:text-amber-200 px-2 py-1 rounded-xl border border-stone-700/50 transition-all text-right"
                      >
                        {labelFor(item.title, locale)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. Canonical Coptic Iconography Secrets Guide */}
                <div className="bg-stone-900/70 border border-amber-500/20 rounded-3xl p-4 backdrop-blur-md space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                      <Sparkles size={16} className="text-amber-400" />
                      {tx("aboutTheCopticIcon")}
                    </h3>
                    <span className="text-[10px] font-bold px-4 py-2 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      {tx("principles")}
                    </span>
                  </div>

                  {/* 1. Colors */}
                  <div>
                    <h4 className="text-xs font-bold text-amber-200/90 mb-2 flex items-center gap-2">
                      <span>🎨</span> {tx("rule1")}
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {CANONICAL_COPTIC_RULES.colors.map((c, i) => (
                        <div key={i} className="p-4 rounded-xl bg-stone-950/60 border border-stone-800 flex items-start gap-2">
                          <span className="w-14 h-14 rounded-full shrink-0 mt-2 border border-white/20" style={{ backgroundColor: c.hex }} />
                          <div>
                            <span className="block text-[11px] font-bold text-stone-200">{labelFor(c.name, locale)}</span>
                            <span className="block text-[9px] text-stone-400 leading-tight">{labelFor(c.meaning, locale)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 2. Perspective */}
                  <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/15">
                    <h4 className="text-xs font-bold text-amber-300 mb-2 flex items-center gap-2">
                      <span>📐</span> {tx("rule2")}
                    </h4>
                    <p className="text-[11px] text-stone-300 leading-relaxed">
                      {tx("rule2Text")}
                    </p>
                  </div>

                  {/* 3. Features & 4. Symbols */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="p-4 rounded-2xl bg-stone-950/60 border border-stone-800">
                      <h4 className="text-xs font-bold text-amber-200 mb-2 flex items-center gap-2">
                        <span>👁️</span> {tx("rule3")}
                      </h4>
                      <ul className="text-[10px] text-stone-300 space-y-2">
                        {CANONICAL_COPTIC_RULES.facialFeatures.slice(0, 3).map((f, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="text-amber-400 font-bold">•</span>
                            <span><strong>{labelFor(f.feature, locale)}:</strong> {labelFor(f.meaning, locale)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="p-4 rounded-2xl bg-stone-950/60 border border-stone-800">
                      <h4 className="text-xs font-bold text-amber-200 mb-2 flex items-center gap-2">
                        <span>☦️</span> {tx("rule4")}
                      </h4>
                      <ul className="text-[10px] text-stone-300 space-y-2">
                        {CANONICAL_COPTIC_RULES.symbols.map((s, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="text-amber-400 font-bold">•</span>
                            <span><strong>{labelFor(s.symbol, locale)}:</strong> {labelFor(s.meaning, locale)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column (Generated Result & Interactive Live Loader) - 5 cols */}
              <div className="lg:col-span-5 flex flex-col gap-2 sticky top-8">
                <div className="bg-stone-900/80 border border-amber-500/30 rounded-3xl p-2 md:p-4 backdrop-blur-xl shadow-2xl flex flex-col items-center">
                  <div className="w-full flex items-center justify-between mb-2">
                    <h2 className="text-sm font-bold text-amber-200 flex items-center gap-1">
                      <ImageIcon size={16} className="text-amber-400" />
                      {tx("preview")}
                    </h2>
                    {currentIcon && (
                      <span className="text-[11px] font-bold px-2 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        {currentIcon.styleTitle}
                      </span>
                    )}
                  </div>

                  {/* Image Display Card / Interactive Loader Animation */}
                  <div className="w-full min-h-[380px] md:min-h-[440px] bg-black/60 rounded-2xl border border-white/5 flex flex-col items-center justify-center relative overflow-hidden group shadow-inner">
                    {isGenerating ? (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex flex-col items-center gap-2 p-4 text-center w-full max-w-sm"
                      >
                        {/* Golden Coptic Halo & Cross Animated Icon */}
                        <div className="relative flex items-center justify-center">
                          <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
                            className="w-24 h-24 rounded-full border-2 border-dashed border-amber-400/40 flex items-center justify-center"
                          />
                          <motion.div
                            animate={{ scale: [1, 1.1, 1], opacity: [0.7, 1, 0.7] }}
                            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                            className="absolute w-8 h-8 rounded-full bg-amber-500/20 blur-md"
                          />
                          <div className="absolute text-amber-300 text-2xl font-serif">
                            {LOADING_STAGES(tx)[loadingStageIdx].icon}
                          </div>
                        </div>

                        {/* Current Stage Indicator */}
                        <div className="w-full">
                          <AnimatePresence mode="wait">
                            <motion.p
                              key={loadingStageIdx}
                              initial={{ opacity: 0, y: 5 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -5 }}
                              className="text-sm font-bold text-amber-200 min-h-[40px] flex items-center justify-center"
                            >
                              {LOADING_STAGES(tx)[loadingStageIdx].text}
                            </motion.p>
                          </AnimatePresence>

                          {/* Progress Bar Animation */}
                          <div className="w-full bg-stone-800/90 h-8 rounded-full mt-2 overflow-hidden border border-amber-500/20">
                            <motion.div
                              className="h-full bg-linear-to-r from-amber-500 to-yellow-300 rounded-full"
                              animate={{ width: `${LOADING_STAGES(tx)[loadingStageIdx].progress}%` }}
                              transition={{ duration: 0.8, ease: "easeOut" }}
                            />
                          </div>
                        </div>

                        {/* Spiritual Meditation Box during Generation */}
                        <div className="mt-2 p-2 rounded-2xl bg-amber-950/40 border border-amber-500/20 text-xs text-amber-100/90 leading-relaxed font-serif text-center w-full">
                          <p className="text-[10px] text-amber-400/70 font-semibold mb-4">
                            {tx("meditation")}
                          </p>
                          <AnimatePresence mode="wait">
                            <motion.p
                              key={spiritualQuoteIdx}
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className="italic text-amber-200"
                            >
                              {SPIRITUAL_MEDITATIONS(tx)[spiritualQuoteIdx]}
                            </motion.p>
                          </AnimatePresence>
                        </div>
                      </motion.div>
                    ) : currentIcon ? (
                      <>
                        <Image
                          unoptimized
                          width={1024}
                          height={1024}
                          src={currentIcon.imageUrl}
                          alt={currentIcon.prompt}
                          className="w-full h-auto max-h-[500px] object-contain rounded-2xl shadow-2xl transition-transform duration-500 group-hover:scale-[1.02]"
                        />

                        {currentIcon.copticInscription && (
                          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/80 backdrop-blur-md px-2 py-2 rounded-full border border-amber-400/50 shadow-xl pointer-events-none z-10">
                            <span lang="cop" dir="ltr" className="text-amber-300 font-coptic text-sm md:text-base font-bold tracking-widest">
                              {currentIcon.copticInscription}
                            </span>
                          </div>
                        )}

                        {/* Hover action overlay */}
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center gap-1 p-4">
                          <button
                            onClick={() => setModalIcon(currentIcon)}
                            className="bg-amber-400 text-stone-950 font-bold px-4 py-1 rounded-xl text-xs flex items-center gap-1 shadow-lg hover:bg-amber-300 transition-colors"
                          >
                            <Eye size={15} />
                            <span>{tx("viewAndMeditation")}</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-1 p-4 text-center text-stone-500">
                        <ImageIcon size={36} className="text-stone-700 mb-2" />
                        <p className="text-sm font-medium text-stone-400">{tx("noIconYet")}</p>
                        <p className="text-xs text-stone-400 max-w-xs">
                          {tx("nameASaintOrSceneChoose")}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Theological Insight snippet if available */}
                  {currentIcon && currentIcon.theologicalInsight && !isGenerating && (
                    <div className="w-full mt-2 p-2 rounded-2xl bg-amber-950/30 border border-amber-500/20 text-xs text-amber-100/90 leading-relaxed font-serif">
                      <p className="font-bold text-amber-300 mb-4 flex items-center gap-1">
                        <CheckCircle2 size={13} />
                        {tx("meditationOnTheIcon")}
                      </p>
                      <p className="line-clamp-4">{currentIcon.theologicalInsight}</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          ) : (
            /* Gallery Tab */
            <motion.div
              key="gallery-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex flex-col gap-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg md:text-xl font-bold text-amber-100 flex items-center gap-1">
                    <ImageIcon className="text-amber-400" size={20} />
                    {tx("yourIconGallery")}
                  </h2>
                  <p className="text-xs text-stone-400">
                    {tx("iconsSavedOnThisDeviceReady")}
                  </p>
                </div>

                {gallery.length > 0 && (
                  <button
                    onClick={() => {
                      if (confirm(tx("clearTheIconsSavedOnThis"))) {
                        setGallery([]);
                        localStorage.removeItem(LOCAL_STORAGE_KEY);
                        toast.success(tx("galleryCleared"));
                      }
                    }}
                    className="text-xs text-rose-400 hover:text-rose-300 px-2 py-1 rounded-xl bg-rose-950/30 border border-rose-800/40"
                  >
                    {tx("clearGallery")}
                  </button>
                )}
              </div>

              {gallery.length === 0 ? (
                <div className="bg-stone-900/40 border border-white/5 rounded-3xl p-8 text-center flex flex-col items-center gap-2">
                  <ImageIcon size={40} className="text-stone-700" />
                  <h3 className="text-base font-bold text-stone-300">{tx("theGalleryIsEmpty")}</h3>
                  <p className="text-xs text-stone-500 max-w-sm">
                    {tx("iconsYouCreateAreSavedHere")}
                  </p>
                  <button
                    onClick={() => setActiveTab("create")}
                    className="mt-2 px-4 py-1 rounded-xl bg-amber-400 text-stone-950 font-bold text-xs"
                  >
                    {tx("createYourFirstIcon")}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                  {gallery.map((item) => (
                    <motion.div
                      key={item.id}
                      whileHover={{ y: -4 }}
                      onClick={() => setModalIcon(item)}
                      className="bg-stone-900/70 border border-stone-800 hover:border-amber-500/40 rounded-2xl overflow-hidden cursor-pointer shadow-lg group transition-all"
                    >
                      <div className="relative aspect-square bg-black/50 overflow-hidden">
                        <Image
                          unoptimized
                          width={512}
                          height={512}
                          src={item.imageUrl}
                          alt={item.prompt}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          loading="lazy"
                        />
                        <div className="absolute top-4 right-4">
                          <span className="text-[10px] font-bold px-2 py-2 rounded-full bg-black/70 text-amber-300 border border-amber-400/30 backdrop-blur-md">
                            {item.styleTitle}
                          </span>
                        </div>
                      </div>
                      <div className="p-2">
                        <p className="text-xs font-bold text-stone-200 line-clamp-2 mb-2">
                          {item.prompt}
                        </p>
                        <p className="text-[10px] text-stone-500">
                          {new Date(item.createdAt).toLocaleDateString(dateLocale(locale))}
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Fullscreen & Theological Detail Modal */}
      <IconGalleryModal
        icon={modalIcon}
        isOpen={Boolean(modalIcon)}
        onClose={() => setModalIcon(null)}
        onToggleFavorite={toggleFavorite}
      />
    </div>
  );
}

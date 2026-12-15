"use client";
import { AI_TIMEOUT_MS, fetchWithTimeout } from "@/lib/fetch-timeout";

import { copyWithToast } from "@/lib/share";
import React, { useState, useEffect } from "react";
import {
  Sparkles,
  FileText,
  Presentation,
  Download,
  Copy,
  Trash2,
  Loader2,
  FileDown,
  Plus,
  X,
} from "lucide-react";
import BackButton from "@/components/navigation/BackButton";
import { toast } from "sonner";
import { exportToPowerPoint, exportToWord, exportToPDF } from "@/lib/prep-export";
import VoiceRecorderButton from "@/components/notes/VoiceRecorderButton";
import LessonsSidebar, { SavedLesson } from "@/components/notes/LessonsSidebar";
import PresentationBuilderClient from "@/components/slides/PresentationBuilderClient";
import { supabase } from "@/lib/supabase";
import { useTranslations } from "next-intl";
import { errorMessage, serverMessage } from "@/lib/error-message";
import OfflineAiNotice from "@/components/OfflineAiNotice";
import { useOnlineStatus } from "@/lib/use-stored-state";
import { useModalA11y } from "@/lib/use-modal-a11y";

export default function PreparationPage() {
  const tx = useTranslations("Lesson");
  const online = useOnlineStatus();
  const t = useTranslations('Preparation');
  const [activeTab, setActiveTab] = useState<"notes" | "slides">("notes");
  const [title, setTitle] = useState(t('newLesson'));
  const [content, setContent] = useState("");
  const [currentLessonId, setCurrentLessonId] = useState<string | null>(null);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const aiDialogRef = useModalA11y(() => setIsAiModalOpen(false), tx("aiLessonRequirements"));
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState<string | null>(null);

  // Form State for AI Prep Modal
  const [topic, setTopic] = useState("");
  const [audience, setAudience] = useState(tx("prepAndSecondary"));
  const [duration, setDuration] = useState(tx("n30Minutes"));
  const [style, setStyle] = useState(tx("interactiveStorytelling"));
  const [mainGoal, setMainGoal] = useState("");

  // New features state
  const [extraDetails, setExtraDetails] = useState("");
  const [extraSources, setExtraSources] = useState<string[]>([""]);
  const [options, setOptions] = useState({
    includeVerses: true,
    includeFatherQuotes: true,
    includePrayer: false,
    includeActivity: false,
    includeSummary: true,
  });

  // تحميل المسودة المحفوظة تلقائياً
  useEffect(() => {
    const saved = localStorage.getItem("prep_draft_content");
    const savedTitle = localStorage.getItem("prep_draft_title");
    if (saved) setContent(saved);
    if (savedTitle) setTitle(savedTitle);
  }, []);

  // الحفظ التلقائي في LocalStorage
  const handleContentChange = (val: string) => {
    setContent(val);
    localStorage.setItem("prep_draft_content", val);
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    localStorage.setItem("prep_draft_title", val);
  };

  // حفظ الدرس في Supabase
  const saveLessonToDatabase = async (generatedResult: string, lessonTitle: string) => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const lessonData = {
        title: lessonTitle || topic || t('newLesson'),
        note_content: content,
        requirements: { topic, audience, duration, style, mainGoal },
        options,
        generated_content: generatedResult,
        extra_sources: extraSources.filter((s) => s.trim()),
      };

      if (session?.user) {
        const { data, error } = await supabase
          .from("lesson_notes")
          .insert({
            user_id: session.user.id,
            ...lessonData,
          })
          .select("id")
          .single();

        if (!error && data) {
          setCurrentLessonId(data.id);
        }
      }

      // حفظ نسخة في LocalStorage كـ Fallback
      const localSaved = localStorage.getItem("local_saved_lessons");
      const existing: SavedLesson[] = localSaved ? JSON.parse(localSaved) : [];
      const newLessonItem: SavedLesson = {
        id: `local_${Date.now()}`,
        created_at: new Date().toISOString(),
        ...lessonData,
      };
      localStorage.setItem("local_saved_lessons", JSON.stringify([newLessonItem, ...existing]));
    } catch (err) {
      console.warn("Failed to auto-save lesson to DB:", err);
    }
  };

  // توليد التحضير بالذكاء الاصطناعي
  const handleGeneratePrep = async () => {
    setIsGenerating(true);
    try {
      const res = await fetchWithTimeout("/api/notes/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          noteText: content,
          requirements: {
            topic: topic || title,
            audience,
            duration,
            style,
            mainGoal,
          },
          options,
          extraDetails,
          extraSources,
          format: "full",
        }),
      }, AI_TIMEOUT_MS);

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('generateError'));

      if (data.result) {
        handleContentChange(data.result);
        const resolvedTitle = topic || title;
        if (topic) handleTitleChange(topic);
        setIsAiModalOpen(false);
        toast.success(t('generateSuccess'));
        await saveLessonToDatabase(data.result, resolvedTitle);
      }
    } catch (err) {
      toast.error(serverMessage(errorMessage(err), t('generateError')));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSelectLesson = (lesson: SavedLesson) => {
    setCurrentLessonId(lesson.id);
    setTitle(lesson.title);
    setContent(lesson.generated_content || lesson.note_content || "");
    if (lesson.requirements) {
      if (lesson.requirements.topic) setTopic(lesson.requirements.topic);
      if (lesson.requirements.audience) setAudience(lesson.requirements.audience);
      if (lesson.requirements.duration) setDuration(lesson.requirements.duration);
      if (lesson.requirements.style) setStyle(lesson.requirements.style);
      if (lesson.requirements.mainGoal) setMainGoal(lesson.requirements.mainGoal);
    }
    if (lesson.options) setOptions(lesson.options);
    if (lesson.extra_sources) setExtraSources(lesson.extra_sources);
    toast.success(t('savedSuccess', { title: lesson.title }));
  };

  const handleNewLesson = () => {
    setCurrentLessonId(null);
    setTitle(t('newLesson'));
    setContent("");
    setTopic("");
    setMainGoal("");
    setExtraDetails("");
    setExtraSources([""]);
    localStorage.removeItem("prep_draft_content");
    localStorage.removeItem("prep_draft_title");
    toast.info(t('newDraftOpened'));
  };

  return (
    <div className="min-h-screen bg-[#fdfbf7] text-[#2d1b18] flex flex-col font-sans pb-[calc(env(safe-area-inset-bottom,0px)+5px)]">
      {/* Header */}
      <header className="bg-[#5c4538] text-[#e8cfae] px-4 py-2 sm:px-4 flex flex-wrap items-center justify-between gap-2 shadow-md sticky top-0 z-30 pt-[calc(env(safe-area-inset-top,0px)+3px)]">
        <div className="flex items-center gap-2">
          <BackButton
            className="p-2 hover:bg-white/10 rounded-xl transition-colors text-white flex items-center justify-center"
            iconSize={20}
            title={t('back')}
          />
          <div>
            <h1 className="text-lg sm:text-xl font-black">{t('title')}</h1>
            <p className="text-xs text-[#f3e3cc] hidden sm:block">{t('subtitle')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Toggle: Notes vs PowerPoint Slides */}
          <div className="bg-white/10 p-2 rounded-xl flex items-center gap-2 border border-white/10">
            <button
              onClick={() => setActiveTab("notes")}
              aria-pressed={activeTab === "notes"}
              className={`min-h-9 px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                activeTab === "notes"
                  ? "bg-amber-500 text-stone-950 shadow-md font-black"
                  : "text-[#f6ead8] hover:text-white"
              }`}
            >
              <FileText size={15} />
              <span>{t('notesTab')}</span>
            </button>
            <button
              onClick={() => setActiveTab("slides")}
              aria-pressed={activeTab === "slides"}
              className={`min-h-9 px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                activeTab === "slides"
                  ? "bg-amber-500 text-stone-950 shadow-md font-black"
                  : "text-[#f6ead8] hover:text-white"
              }`}
            >
              <Presentation size={15} />
              <span>{t('slidesTab')}</span>
            </button>
          </div>

          {/* Lessons Sidebar */}
          <LessonsSidebar
            onSelectLesson={handleSelectLesson}
            onNewLesson={handleNewLesson}
            currentLessonId={currentLessonId}
          />

          {activeTab === "notes" && (
            <button
              onClick={() => setIsAiModalOpen(true)}
              className="flex items-center gap-2 bg-linear-to-r from-amber-500 to-yellow-600 hover:from-amber-600 hover:to-yellow-700 text-stone-950 font-black px-2 py-2 rounded-xl text-xs sm:text-sm shadow-md transition-all active:scale-95"
            >
              <Sparkles size={16} />
              <span className="hidden sm:inline">{t('generateAi')}</span>
              <span className="sm:hidden">AI 🪄</span>
            </button>
          )}
        </div>
      </header>

      {/* Conditional Rendering: Notes Prep Mode vs Slides Presentation Mode */}
      {activeTab === "slides" ? (
        <div className="flex-1">
          <PresentationBuilderClient
            initialTitle={title}
            initialContent={content}
            isEmbedded={true}
          />
        </div>
      ) : (
        /* Main Container */
        <div data-page-main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-4 flex flex-col gap-2">
        {/* Title & Toolbar */}
        <div className="bg-white rounded-3xl p-4 sm:p-4 shadow-sm border border-stone-200/80 flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
          <input
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            className="text-xl sm:text-2xl font-black bg-transparent border-b-2 border-stone-200 focus:border-amber-600 outline-none pb-2 flex-1 text-[#2d1b18]"
            placeholder={tx("lessonOrSermonTitle")}
          />

          <div className="flex items-center gap-2 flex-wrap">
            {/* Mic Record Button */}
            {/* <VoiceRecorderButton
              onTranscript={(text) => {
                const updated = content ? `${content}\n\n${text}` : text;
                handleContentChange(updated);
              }}
            /> */}

            {/* Quick Actions */}
            <button
              onClick={() => {
                void copyWithToast(content, tx("copied"));
              }}
              className="p-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl transition-colors"
              title={tx("copy")}
            >
              <Copy size={16} />
            </button>

            <button
              onClick={() => {
                if (confirm(tx("clearTheDraftAndStartAgain"))) {
                  handleNewLesson();
                }
              }}
              className="p-2 bg-stone-100 hover:bg-red-100 text-red-600 rounded-xl transition-colors"
              title={tx("clear")}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        {/* Text Area Content */}
        <div className="bg-white rounded-3xl p-4 sm:p-4 shadow-sm border border-stone-200/80 flex-1 flex flex-col min-h-[380px]">
          <textarea
            value={content}
            onChange={(e) => handleContentChange(e.target.value)}
            placeholder={tx("writeYourLessonDraftHereRecord")}
            className="w-full flex-1 min-h-[320px] bg-transparent outline-none resize-none leading-relaxed text-stone-800 text-base sm:text-lg font-medium"
          />
        </div>

        {/* Exports Bar */}
        <div className="bg-white rounded-3xl p-4 sm:p-4 shadow-sm border border-stone-200/80 flex flex-col sm:flex-row items-center justify-between gap-12">
          <div className="flex items-center gap-1 text-stone-600 text-sm font-bold">
            <Download size={18} className="text-amber-700" />
            <span>{tx("export")}</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setActiveTab("slides")}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-2 py-2 bg-linear-to-r from-amber-500 to-yellow-600 hover:from-amber-600 hover:to-yellow-700 text-stone-950 rounded-xl text-xs sm:text-sm font-black shadow-md transition-all active:scale-95"
            >
              <Presentation size={16} />
              <span>{tx("editAsSlides")}</span>
            </button>

            <button
              onClick={async () => {
                setIsExporting("pptx");
                try {
                  await exportToPowerPoint(title, content);
                  toast.success(tx("powerpointExported"));
                } catch {
                  toast.error(tx("powerpointExportFailed"));
                } finally {
                  setIsExporting(null);
                }
              }}
              disabled={!content.trim() || isExporting !== null}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all disabled:opacity-50"
            >
              {isExporting === "pptx" ? <Loader2 size={16} className="animate-spin" /> : <Presentation size={16} />}
              <span>{tx("quickDownloadPptx")}</span>
            </button>

            <button
              onClick={async () => {
                setIsExporting("docx");
                try {
                  await exportToWord(title, content);
                  toast.success(tx("wordExported"));
                } catch {
                  toast.error(tx("wordExportFailed"));
                } finally {
                  setIsExporting(null);
                }
              }}
              disabled={!content.trim() || isExporting !== null}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all disabled:opacity-50"
            >
              {isExporting === "docx" ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
              <span>Word (.docx)</span>
            </button>

            <button
              onClick={async () => {
                setIsExporting("pdf");
                try {
                  await exportToPDF(title, content);
                  toast.success(tx("pdfExported"));
                } catch {
                  toast.error(tx("pdfExportFailed"));
                } finally {
                  setIsExporting(null);
                }
              }}
              disabled={!content.trim() || isExporting !== null}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1 px-4 py-2 bg-stone-800 hover:bg-stone-900 text-white rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all disabled:opacity-50"
            >
              {isExporting === "pdf" ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />}
              <span>PDF (.pdf)</span>
            </button>
          </div>
        </div>
      </div>
      )}

      {/* AI Requirements Modal */}
      {isAiModalOpen && (
        <div ref={aiDialogRef} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-4 sm:p-4 max-w-lg w-full shadow-2xl border border-amber-200/50 space-y-2 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-stone-100 pb-2">
              <div className="flex items-center gap-1">
                <div className="p-2 bg-amber-500/10 text-amber-600 rounded-xl">
                  <Sparkles size={20} />
                </div>
                <h3 className="text-lg font-black text-stone-900">{tx("generateTheLessonWithAI")}</h3>
              </div>
              <button onClick={() => setIsAiModalOpen(false)} className="text-stone-400 hover:text-stone-700 p-2">
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <div>
                <label className="text-xs font-bold text-stone-600 block mb-2">{tx("lessonTopicOrTitle")}</label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder={tx("eGLoveDavidAndGoliath")}
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl p-2 text-sm font-bold outline-none focus:border-amber-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-stone-600 block mb-2">{tx("ageGroup")}</label>
                  <select
                    value={audience}
                    onChange={(e) => setAudience(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl p-2 text-sm font-bold outline-none"
                  >
                    <option value={tx("kindergartenGrade2")}>{tx("kgGrade2")}</option>
                    <option value={tx("grades36")}>{tx("grades362")}</option>
                    <option value={tx("prep")}>{tx("prep")}</option>
                    <option value={tx("secondary")}>{tx("secondary")}</option>
                    <option value={tx("youthAndGraduates")}>{tx("youthAndGraduates")}</option>
                    <option value={tx("congregation")}>{tx("congregation")}</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-stone-600 block mb-2">{tx("approximateLength")}</label>
                  <select
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl p-2 text-sm font-bold outline-none"
                  >
                    <option value={tx("n15MinutesBrief")}>{tx("n15MinutesBrief")}</option>
                    <option value={tx("n30MinutesStandard")}>{tx("n30MinutesStandard")}</option>
                    <option value={tx("n45MinutesDetailed")}>{tx("n45MinutesDetailed")}</option>
                    <option value={tx("oneHourStudy")}>{tx("oneHourStudy")}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-stone-600 block mb-2">{tx("teachingStyle")}</label>
                  <select
                    value={style}
                    onChange={(e) => setStyle(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl p-2 text-sm font-bold outline-none"
                  >
                    <option value={tx("storytelling")}>{tx("storytelling")}</option>
                    <option value={tx("spiritualAndContemplative")}>{tx("spiritualAndContemplative")}</option>
                    <option value={tx("studyAndDoctrine")}>{tx("studyAndDoctrine")}</option>
                    <option value={tx("activitiesAndGames")}>{tx("activitiesAndGames2")}</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-stone-600 block mb-2">{tx("mainGoalOptional")}</label>
                  <input
                    type="text"
                    value={mainGoal}
                    onChange={(e) => setMainGoal(e.target.value)}
                    placeholder={tx("eGBeingHonestWhileStudying")}
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl p-2 text-sm font-bold outline-none"
                  />
                </div>
              </div>

              {/* عناصر ومحتويات الدرس (Checkboxes) */}
              <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200/80 space-y-2">
                <h4 className="font-bold text-xs text-stone-700">{tx("include")}</h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 text-xs font-semibold text-stone-700">
                  {[
                    { key: "includeVerses", label: tx("bibleVerses"), icon: "📖" },
                    { key: "includeFatherQuotes", label: tx("sayingsOfTheFathers"), icon: "✝️" },
                    { key: "includePrayer", label: tx("prayer"), icon: "🙏" },
                    { key: "includeActivity", label: tx("activity"), icon: "🎯" },
                    { key: "includeSummary", label: tx("summary"), icon: "📝" },
                  ].map(({ key, label, icon }) => (
                    <label key={key} className="flex items-center gap-1 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={options[key as keyof typeof options]}
                        onChange={(e) =>
                          setOptions((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="accent-amber-600 rounded w-8 h-8"
                      />
                      <span>{icon} {label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* تفاصيل إضافية من الخادم */}
              <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200/80 space-y-1">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-stone-700">{tx("extraNotes")}</label>
                  <VoiceRecorderButton
                    onTranscript={(text) => setExtraDetails((prev) => (prev ? `${prev} ${text}` : text))}
                  />
                </div>
                <textarea
                  value={extraDetails}
                  onChange={(e) => setExtraDetails(e.target.value)}
                  placeholder={tx("eGMyGroupIsUnder")}
                  rows={2}
                  className="w-full bg-white border border-stone-200 rounded-xl p-2 text-xs font-medium outline-none focus:border-amber-600 resize-none"
                />
              </div>

              {/* مصادر إضافية مخصصة */}
              <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200/80 space-y-2">
                <label className="text-xs font-bold text-stone-700 block">{tx("extraSourcesLinksOrText")}</label>
                {extraSources.map((src, i) => (
                  <div key={i} className="flex gap-1">
                    <input
                      type="text"
                      value={src}
                      onChange={(e) => {
                        const updated = [...extraSources];
                        updated[i] = e.target.value;
                        setExtraSources(updated);
                      }}
                      placeholder={tx("commentaryLinkOrReferenceText")}
                      className="flex-1 bg-white border border-stone-200 rounded-xl px-4 py-2 text-xs font-medium outline-none focus:border-amber-600"
                    />
                    {extraSources.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setExtraSources((prev) => prev.filter((_, idx) => idx !== i))}
                        className="p-2 text-stone-400 hover:text-red-600 transition"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setExtraSources((prev) => [...prev, ""])}
                  className="text-xs text-amber-700 hover:text-amber-800 font-bold flex items-center gap-1"
                >
                  <Plus size={13} /> {tx("addSource")}
                </button>
              </div>
            </div>

            <div className="flex gap-1 justify-end pt-2 border-t border-stone-100">
              <button
                onClick={() => setIsAiModalOpen(false)}
                className="px-4 py-2 text-stone-600 font-bold hover:bg-stone-100 rounded-xl text-sm"
              >
                {tx("cancel")}
              </button>
              <OfflineAiNotice className="me-auto" />
              <button
                onClick={handleGeneratePrep}
                disabled={isGenerating || !online}
                className="flex items-center gap-1 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-sm font-bold shadow-md transition-all"
              >
                {isGenerating ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>{tx("writingTheLesson")}</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    <span>{tx("generate")}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

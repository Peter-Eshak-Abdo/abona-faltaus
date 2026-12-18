"use client";
import { Skeleton } from "@/components/ui/skeleton";
import { dateLocale } from "@/lib/date-locale";
import { useLocale, useTranslations } from "next-intl";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { motion, AnimatePresence } from "framer-motion";
import { BookOpen, Plus, Trash2, X, PanelRight, Calendar } from "lucide-react";
import { toast } from "@/lib/toast";
import { useModalA11y } from "@/lib/use-modal-a11y";

export interface LessonRequirements {
  topic?: string;
  audience?: string;
  duration?: string;
  style?: string;
  mainGoal?: string;
}

export interface LessonOptions {
  includeVerses: boolean;
  includeFatherQuotes: boolean;
  includePrayer: boolean;
  includeActivity: boolean;
  includeSummary: boolean;
}

export interface SavedLesson {
  id: string;
  title: string;
  created_at: string;
  note_content: string;
  requirements?: LessonRequirements;
  options?: LessonOptions;
  generated_content: string;
  extra_sources?: string[];
}

interface LessonsSidebarProps {
  onSelectLesson: (lesson: SavedLesson) => void;
  onNewLesson: () => void;
  currentLessonId?: string | null;
}

export default function LessonsSidebar({
  onSelectLesson,
  onNewLesson,
  currentLessonId,
}: LessonsSidebarProps) {
  const tx = useTranslations("Lesson");
  const locale = useLocale();
  const [lessons, setLessons] = useState<SavedLesson[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const panelRef = useModalA11y(() => setIsOpen(false), tx("mySavedLessons"));
  const [loading, setLoading] = useState(false);

  const fetchLessons = async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        // إذا لم يكن مسجلاً، جلب من LocalStorage كـ Fallback
        const localSaved = localStorage.getItem("local_saved_lessons");
        if (localSaved) {
          try {
            setLessons(JSON.parse(localSaved));
          } catch {}
        }
        return;
      }

      setLoading(true);
      const { data, error } = await supabase
        .from("lesson_notes")
        .select("id, title, created_at, note_content, requirements, options, generated_content, extra_sources")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false });

      if (error) {
        console.warn("Supabase fetch lessons warning:", error.message);
        // Fallback to local storage
        const localSaved = localStorage.getItem("local_saved_lessons");
        if (localSaved) setLessons(JSON.parse(localSaved));
      } else if (data) {
        setLessons(data);
      }
    } catch (err) {
      console.error("Fetch lessons error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLessons();
  }, []);

  const deleteLesson = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(tx("deleteThisSavedLesson"))) return;

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.user) {
        await supabase.from("lesson_notes").delete().eq("id", id);
      }

      const updated = lessons.filter((l) => l.id !== id);
      setLessons(updated);
      localStorage.setItem("local_saved_lessons", JSON.stringify(updated));
      toast.success(tx("lessonDeleted"));
    } catch (err) {
      console.error("Delete lesson error:", err);
      toast.error(tx("theLessonCouldNotBeDeleted"));
    }
  };

  return (
    <>
      {/* زرار فتح القائمة الجانبية */}
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          fetchLessons();
        }}
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-border bg-card px-3 text-sm font-bold text-card-foreground transition-colors hover:bg-muted"
        title={tx("previousLessons")}
        aria-label={tx("savedLessons")}
      >
        <PanelRight size={16} />
        <span className="hidden sm:inline">{tx("savedLessons")}</span>
      </button>

      {/* شاشة الـ Sidebar */}
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50"
              onClick={() => setIsOpen(false)}
            />

            <motion.div ref={panelRef}
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 h-full w-[310px] max-w-[85vw] bg-card text-foreground z-50 flex flex-col shadow-2xl border-l border-border"
            >
              {/* Header */}
              <div className="p-4 border-b border-border flex justify-between items-center bg-card">
                <div className="flex items-center gap-1">
                  <BookOpen size={18} className="text-primary-readable" />
                  <h2 className="font-black text-base text-primary-readable">{tx("mySavedLessons")}</h2>
                </div>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Action Button: درس جديد */}
              <div className="p-2 border-b border-border">
                <button
                  onClick={() => {
                    onNewLesson();
                    setIsOpen(false);
                  }}
                  className="w-full py-2 px-4 bg-primary hover:bg-primary/90 text-primary-foreground font-black rounded-xl text-xs sm:text-sm flex items-center justify-center gap-1 transition shadow-sm"
                >
                  <Plus size={16} />
                  <span>{tx("newLesson")}</span>
                </button>
              </div>

              {/* القائمة */}
              <div className="flex-1 overflow-y-auto p-4 space-y-1">
                {loading ? (
                  <div role="status" aria-label={tx("loadingYourLessons")} className="space-y-2">
                    {[1, 2, 3, 4].map((i) => (
                      <Skeleton key={i} className="h-14 rounded-xl" />
                    ))}
                  </div>
                ) : lessons.length === 0 ? (
                  <div className="text-center py-8 px-4 text-muted-foreground space-y-1">
                    <BookOpen size={32} className="mx-auto opacity-30 text-primary-readable" />
                    <p className="text-xs">{tx("noSavedLessonsYet")}</p>
                    <p className="text-xs text-muted-foreground">
                      {tx("lessonsYouGenerateAreSavedHere")}
                    </p>
                  </div>
                ) : (
                  lessons.map((lesson) => (
                    <div
                      key={lesson.id}
                      onClick={() => {
                        onSelectLesson(lesson);
                        setIsOpen(false);
                      }}
                      className={`p-0.5 rounded-2xl cursor-pointer flex justify-between items-start group transition-all border ${
                        currentLessonId === lesson.id
                          ? "bg-primary/10 border-primary shadow-sm"
                          : "bg-card hover:bg-muted border-border hover:border-border"
                      }`}
                    >
                      <div className="flex-1 min-w-0 pr-1">
                        <p className="font-bold text-xs sm:text-sm text-foreground truncate">
                          {lesson.title || tx("untitledLesson")}
                        </p>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground mt-2">
                          <Calendar size={11} className="text-primary-readable" />
                          <span>
                            {lesson.created_at
                              ? new Date(lesson.created_at).toLocaleDateString(dateLocale(locale), {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })
                              : tx("draft")}
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={(e) => deleteLesson(lesson.id, e)}
                        className="p-2 text-muted-foreground hover:text-danger hover:bg-danger/15 rounded-lg transition"
                        title={tx("deleteLesson")}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

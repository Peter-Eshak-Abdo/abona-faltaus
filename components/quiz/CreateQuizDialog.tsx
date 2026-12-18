"use client"
import CopticLoader from "@/components/loading/CopticLoader";
import OfflineAiNotice from "@/components/OfflineAiNotice";
import { AI_TIMEOUT_MS, fetchWithTimeout } from "@/lib/fetch-timeout";
import { useTranslations } from "next-intl";

import { useState, useRef, useEffect } from "react"
import { createPortal } from "react-dom"
import { supabase } from "@/lib/supabase"
import { createQuiz, updateQuiz } from "@/lib/supabase-utils"
import { Plus, Trash2, Check, Clock, X, Upload, LayoutDashboard, Settings2, Sparkles } from "lucide-react"
import type { Question, Quiz } from "@/types/quiz"
import type { User } from "@supabase/supabase-js"
import { motion } from "framer-motion"
import * as XLSX from "xlsx"
import { Checkbox } from "@/components/ui/checkbox"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Button } from "../ui/button"
import { savePendingQuiz } from "@/lib/offline-quiz-store"
import { toast } from "@/lib/toast"
import { errorMessage, serverMessage } from "@/lib/error-message";
import { useModalA11y } from "@/lib/use-modal-a11y";

/** Question shape returned by /api/quizzes/generate (1-based correctAnswer). */
type GeneratedQuestion = {
  title?: string;
  text?: string;
  type?: Question["type"];
  options?: string[];
  correctAnswer?: number;
  timeLimit?: number;
};
type ImportRow = Array<string | number | undefined>;
type HistoryEntry = { id?: string; code?: string; title?: string };

interface CreateQuizDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  initialData?: Quiz | null
}

const COLORS = ["bg-red-500", "bg-green-500", "bg-blue-500", "bg-yellow-500"];

const QUIZ_DRAFT_KEY = "draft:quiz_new";
function readQuizDraft(): { title: string; description: string; questions: Question[] } | null {
  try {
    const d = JSON.parse(localStorage.getItem(QUIZ_DRAFT_KEY) ?? "null");
    return d && Array.isArray(d.questions) ? d : null;
  } catch {
    return null;
  }
}

export default function CreateQuizDialog({ open, onOpenChange, onSuccess, initialData }: CreateQuizDialogProps) {
  const tx = useTranslations("ExamUi");
  const tr = useTranslations("Resilience");
  const dialogRef = useModalA11y(() => onOpenChange(false), tx("createAQuiz"));
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<"edit">("edit");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form State
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [questions, setQuestions] = useState<Question[]>([])
  const [shuffleQuestions, setShuffleQuestions] = useState(false)
  const [shuffleChoices, setShuffleChoices] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitLockRef = useRef(false)
  const [isEditing, setIsEditing] = useState(false)

  // AI Generator Modal State
  const [isAiModalOpen, setIsAiModalOpen] = useState(false)
  const [aiTopic, setAiTopic] = useState("")
  const [aiCount, setAiCount] = useState(5)
  const [aiAudience, setAiAudience] = useState(tx("prepAndSecondary"))
  const [aiType, setAiType] = useState<"choice" | "tf" | "mixed">("mixed")
  const [aiDifficulty, setAiDifficulty] = useState("متوسط")
  const [isGeneratingAi, setIsGeneratingAi] = useState(false)
  const [aiProgress, setAiProgress] = useState(0)
  const [aiTimeLeft, setAiTimeLeft] = useState(0)
  const [aiStatusMessage, setAiStatusMessage] = useState("")

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data?.user || null));
    if (open) {
      if (initialData) {
        setTitle(initialData.title);
        setDescription(initialData.description || "");
        setQuestions(initialData.questions || []);
        setShuffleQuestions(initialData.shuffle_questions || false);
        setShuffleChoices(initialData.shuffle_choices || false);
        setIsEditing(true);
      } else {
        // A new quiz continues from the draft left by a crash, a reload or an accidental close.
        const draft = readQuizDraft();
        setTitle(draft?.title ?? ""); setDescription(draft?.description ?? ""); setQuestions(draft?.questions ?? []);
        if (draft) toast.info(tr("draftRestored"));
        setShuffleQuestions(false); setShuffleChoices(false); setIsEditing(false);
      }
    }
  }, [open, initialData, tr]);

  useEffect(() => {
    if (!open || isEditing) return;
    try {
      if (title || questions.length > 0) localStorage.setItem(QUIZ_DRAFT_KEY, JSON.stringify({ title, description, questions }));
    } catch {
      // storage full or blocked
    }
  }, [open, isEditing, title, description, questions]);

  const addQuestion = () => {
    const newQuestion: Question = {
      id: crypto.randomUUID(),
      type: "multiple-choice",
      text: "",
      choices: ["", "", "", ""],
      correctAnswer: 0,
      timeLimit: 20,
    }
    setQuestions([...questions, newQuestion])
  }

  const updateQuestion = (index: number, updates: Partial<Question>) => {
    const updated = [...questions];
    const q = { ...updated[index], ...updates };

    // منطق تحويل النوع (صح/خطأ)
    if (updates.type === "true-false") {
      q.choices = ["خطأ", "صح"];
      q.correctAnswer = 0;
    } else if (updates.type === "multiple-choice" && q.choices.length === 2) {
      q.choices = ["", "", "", ""];
    }

    updated[index] = q;
    setQuestions(updated);
  }

  const validateAndSubmit = async () => {
    // Synchronous guard: a double click lands before `isSubmitting` re-renders the button disabled.
    if (submitLockRef.current) return;
    if (!title.trim()) return void toast.error(tx("pleaseEnterTheQuizName"))
    if (questions.length === 0) return void toast.error(tx("addAtLeastOneQuestion"))

    submitLockRef.current = true;
    setIsSubmitting(true)
    try {
      const { generateUniqueQuizCode } = await import("@/lib/supabase-utils");
      const generatedCode = initialData?.code || (await generateUniqueQuizCode());
      const quizData: Omit<Quiz, "id"> & { code: string } = {
        title: title.trim(),
        description: description.trim(),
        questions,
        shuffle_questions: shuffleQuestions,
        shuffle_choices: shuffleChoices,
        created_by: user?.id || "guest",
        created_at: new Date().toISOString(),
        is_deleted: false,
        deleted_at: null,
        code: generatedCode,
      };

      if (isEditing && initialData) {
        if (!navigator.onLine) {
          toast.error(tx("noInternet"), {
            description: tx("aQuizCanTBeEdited"),
          });
          return;
        }
        await updateQuiz(initialData.id, quizData);
        // حفظ في التاريخ المحلي
        const savedHistory = localStorage.getItem("my_quizzes_history");
        const history: HistoryEntry[] = savedHistory ? JSON.parse(savedHistory) : [];
        const index = history.findIndex((h) => h.id === initialData.id || h.code === initialData.code);
        if (index > -1) {
          history[index] = { ...history[index], title: quizData.title, code: initialData.code || generatedCode };
        } else {
          history.unshift({ id: initialData.id, code: initialData.code || generatedCode, title: quizData.title });
        }
        localStorage.setItem("my_quizzes_history", JSON.stringify(history));
      } else if (!navigator.onLine) {
        // أوفلاين: حفظ محلياً للرفع لاحقاً
        await savePendingQuiz(quizData, user?.id || "guest");
        toast.success(tx("quizSavedOnThisDevice"), {
          description: tx("itWillUploadWhenYouAre"),
          duration: 6000,
        });
      } else {
        const res = await createQuiz(quizData);
        const newId = typeof res === "object" ? res.id : res;
        const newCode = (typeof res === "object" ? res.code : generatedCode) || generatedCode;

        // حفظ في التاريخ المحلي للوصول السريع
        const savedHistory = localStorage.getItem("my_quizzes_history");
        const history = savedHistory ? JSON.parse(savedHistory) : [];
        history.unshift({ id: newId, code: newCode, title: quizData.title });
        localStorage.setItem("my_quizzes_history", JSON.stringify(history));

        toast.success(tx("quizCreated", { code: newCode }), {
          duration: 8000,
        });
      }

      onSuccess();
      localStorage.removeItem(QUIZ_DRAFT_KEY);
      onOpenChange(false);
    } catch (error) {
      console.error("Quiz save error:", error);
      toast.error(serverMessage(errorMessage(error), tx("theQuizCouldNotBeSaved")));
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false)
    }
  }

  // 1. تحميل ملف Template
  const downloadTemplate = () => {
    const templateData = [
      [tx("quizInformationOptional"), tx("quizName"), tx("sampleQuiz"), tx("description"), tx("quizDescriptionHere")],
      [],
      [tx("question"), tx("option1"), tx("option2"), tx("option3"), tx("option4"), tx("correctOptionNumber14"), tx("timeInSeconds")],
      [tx("whatIsTheCapitalOfEgypt"), tx("cairo"), tx("alexandria"), tx("aswan"), tx("giza"), "1", "20"],
      [tx("n105Equals"), "10", "15", "20", "25", "2", "15"],
      [tx("theSkyIsBlue"), "صح", "خطأ", "", "", "1", "10"]
    ];
    const ws = XLSX.utils.aoa_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tx("questions"));
    XLSX.writeFile(wb, "quiz_template.xlsx");
  };

  // 2. تصدير الأسئلة الحالية لملف Excel
  const exportToExcel = () => {
    if (questions.length === 0) return void toast.error(tx("thereAreNoQuestionsToExport"));
    const exportData = [
      [tx("question"), tx("option1"), tx("option2"), tx("option3"), tx("option4"), tx("correctOptionNumber14"), tx("timeInSeconds")],
      ...questions.map(q => [
        q.text,
        q.choices[0], q.choices[1], q.choices[2], q.choices[3],
        (q.correctAnswer + 1).toString(),
        q.timeLimit.toString()
      ])
    ];
    const ws = XLSX.utils.aoa_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tx("quizQuestions"));
    XLSX.writeFile(wb, `${title || "quiz"}_export.xlsx`);
  };

  // 3. استيراد الأسئلة من ملف Excel
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = new Uint8Array(event.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const json = XLSX.utils.sheet_to_json<ImportRow>(sheet, { header: 1 });
        const cell = (row: ImportRow, i: number) => (row[i] === undefined ? "" : String(row[i]));

        const importedQuestions: Question[] = json.slice(3).filter(row => row[0]).map(row => ({
          id: crypto.randomUUID(),
          text: cell(row, 0),
          choices: [cell(row, 1), cell(row, 2), cell(row, 3), cell(row, 4)],
          correctAnswer: (parseInt(cell(row, 5)) - 1) || 0,
          timeLimit: parseInt(cell(row, 6)) || 20,
          type: (row[3] === "" || !row[3]) ? "true-false" : "multiple-choice"
        }));

        setQuestions(prev => [...prev, ...importedQuestions]);
        toast.success(tx("imported", { count: importedQuestions.length }));
      } catch {
        toast.error(tx("theFileCouldNotBeRead"));
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // 4. توليد بالذكاء الاصطناعي
  const handleGenerateWithAi = async () => {
    if (!aiTopic.trim()) {
      toast.error(tx("pleaseEnterAQuizTopic"));
      return;
    }
    setIsGeneratingAi(true);
    setAiProgress(0);

    // حساب وقت واقعي وديناميكي
    const estimatedTotalSeconds = Math.max(12, Math.round(aiCount * 2.5));
    setAiTimeLeft(estimatedTotalSeconds);
    setAiStatusMessage(tx("writingTheQuestions"));

    let elapsed = 0;
    const interval = setInterval(() => {
      elapsed += 0.5;
      const remaining = Math.max(1, Math.round(estimatedTotalSeconds - elapsed));
      setAiTimeLeft(remaining);

      // يرتفع التقدم تدريجياً حتى 92% وينتظر الاستجابة
      const progressVal = Math.min(92, Math.round((elapsed / estimatedTotalSeconds) * 90));
      setAiProgress(progressVal);

      if (elapsed < 4) {
        setAiStatusMessage(tx("findingBibleAndOrthodoxReferences"));
      } else if (elapsed < 10) {
        setAiStatusMessage(tx("preparingOptionsAndAnswers"));
      } else if (elapsed < 16) {
        setAiStatusMessage(tx("checkingAnswersAndDifficulty"));
      } else {
        setAiStatusMessage(tx("finishingTheQuiz"));
      }
    }, 500);

    try {
      const res = await fetchWithTimeout("/api/quizzes/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: aiTopic.trim(),
          count: aiCount,
          audience: aiAudience,
          type: aiType,
          difficulty: aiDifficulty,
        }),
      }, AI_TIMEOUT_MS);

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tx("generationFailed"));

      const genQuiz = data.quiz;
      if (genQuiz) {
        setAiProgress(100);
        setAiTimeLeft(0);
        setAiStatusMessage(tx("theQuizIsReady"));

        if (genQuiz.title && !title) setTitle(genQuiz.title);
        if (genQuiz.description && !description) setDescription(genQuiz.description);

        const mappedQuestions: Question[] = ((genQuiz.questions || []) as GeneratedQuestion[]).map((q) => ({
          id: crypto.randomUUID(),
          text: q.title || q.text || "",
          type: q.type || (q.options?.length === 2 ? "true-false" : "multiple-choice"),
          choices: q.options || (q.type === "true-false" ? ["خطأ", "صح"] : ["", "", "", ""]),
          correctAnswer: typeof q.correctAnswer === "number" ? Math.max(0, q.correctAnswer - 1) : 0,
          timeLimit: q.timeLimit || 20,
        }));

        setQuestions(prev => [...prev, ...mappedQuestions]);
        toast.success(tx("generated", { count: mappedQuestions.length }));
        setTimeout(() => {
          setIsAiModalOpen(false);
        }, 500);
      }
    } catch (err) {
      toast.error(serverMessage(errorMessage(err), tx("somethingWentWrongWhileGenerating")));
    } finally {
      clearInterval(interval);
      setIsGeneratingAi(false);
    }
  };

  if (typeof window === 'undefined' || !open) return null

  return createPortal(
    <div ref={dialogRef} className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 z-50 font-sans">
      <motion.div
        initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        className="bg-muted rounded-2xl shadow-sm max-w-5xl w-full max-h-[95vh] flex flex-col overflow-hidden border border-border relative"
      >
        {/* Modal التوليد بالذكاء الاصطناعي */}
        {isAiModalOpen && (
          <div className="absolute inset-0 bg-card backdrop-blur-md z-50 flex items-center justify-center p-2">
            <div className="bg-card border border-primary/30 rounded-2xl p-2 max-w-lg w-full shadow-sm space-y-2">
              <div className="flex justify-between items-center border-b pb-2">
                <div className="flex items-center gap-1">
                  <div className="p-1 bg-primary/10 text-primary-readable rounded-xl">
                    <Sparkles size={22} />
                  </div>
                  <h3 className="text-xl font-black text-foreground">{tx("generateAQuizWithAI")}</h3>
                </div>
                <button
                  disabled={isGeneratingAi}
                  onClick={() => setIsAiModalOpen(false)}
                  className="text-muted-foreground hover:text-danger p-2 disabled:opacity-30"
                >
                  <X size={20} />
                </button>
              </div>

              {/* شاشة الـ Loading المتقدمة للـ AI */}
              {isGeneratingAi ? (
                <div className="py-4 px-2 space-y-2 text-center">
                  <CopticLoader />

                  <div className="space-y-2">
                    <h4 className="text-lg font-black text-foreground">
                      {tx("aiIsCreatingYourQuiz")}
                    </h4>
                    <p className="text-xs font-semibold text-primary-readable">
                      {aiStatusMessage}
                    </p>
                  </div>

                  {/* شريط التقدم النسبة المئوية */}
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-xs font-black text-muted-foreground">
                      <span>{tx("progressN", { n: aiProgress })}</span>
                      <span className="flex items-center gap-1 text-primary-readable">
                        <Clock size={13} />
                        {tx("timeLeft", { time: aiTimeLeft > 0 ? tx("secondsN", { n: aiTimeLeft }) : tx("oneMoment") })}
                      </span>
                    </div>

                    <div className="w-full h-12 bg-muted rounded-full overflow-hidden border border-border p-2">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-500 ease-out shadow-sm"
                        style={{ width: `${aiProgress}%` }}
                      />
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    {tx("generatingFor", { count: aiCount, audience: aiAudience })}
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <div>
                      <label className="text-xs font-bold text-muted-foreground block mb-4">{tx("topicOrBibleLiturgicalText")}</label>
                      <input
                        type="text"
                        value={aiTopic}
                        onChange={(e) => setAiTopic(e.target.value)}
                        placeholder={tx("eGTheBookOfJonah")}
                        className="w-full bg-muted border border-border rounded-xl p-2 text-sm font-bold outline-none focus:border-primary"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs font-bold text-muted-foreground block mb-4">{tx("numberOfQuestions")}</label>
                        <select
                          value={aiCount}
                          onChange={(e) => setAiCount(Number(e.target.value))}
                          className="w-full bg-muted border border-border rounded-xl p-1 text-sm font-bold outline-none"
                        >
                          <option value={5}>{tx("n5Questions10S")}</option>
                          <option value={10}>{tx("n10Questions18S")}</option>
                          <option value={15}>{tx("n15Questions25S")}</option>
                          <option value={20}>{tx("n20Questions35S")}</option>
                          <option value={25}>{tx("n25Questions45S")}</option>
                          <option value={30}>{tx("n30Questions55S")}</option>
                          <option value={40}>{tx("n40Questions70S")}</option>
                          <option value={50}>{tx("n50Questions90S")}</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-muted-foreground block mb-4">{tx("ageGroup")}</label>
                        <select
                          value={aiAudience}
                          onChange={(e) => setAiAudience(e.target.value)}
                          className="w-full bg-muted border border-border rounded-xl p-1 text-sm font-bold outline-none"
                        >
                          <option value={tx("sundaySchool")}>{tx("sundaySchool")}</option>
                          <option value={tx("prep")}>{tx("prep")}</option>
                          <option value={tx("secondary")}>{tx("secondary")}</option>
                          <option value={tx("youthAndGraduates")}>{tx("youthAndGraduates")}</option>
                          <option value={tx("servantsAndCongregation")}>{tx("servantsAndCongregation")}</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1">
                      <div>
                        <label className="text-xs font-bold text-muted-foreground block mb-4">{tx("questionType")}</label>
                        <select
                          value={aiType}
                          onChange={(e) => setAiType(e.target.value as typeof aiType)}
                          className="w-full bg-muted border border-border rounded-xl p-1 text-sm font-bold outline-none"
                        >
                          <option value="mixed">{tx("mixedMultipleChoiceTrueFalse")}</option>
                          <option value="choice">{tx("multipleChoiceOnly")}</option>
                          <option value="tf">{tx("trueOrFalseOnly")}</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-muted-foreground block mb-4">{tx("difficulty")}</label>
                        <select
                          value={aiDifficulty}
                          onChange={(e) => setAiDifficulty(e.target.value)}
                          className="w-full bg-muted border border-border rounded-xl p-1 text-sm font-bold outline-none"
                        >
                          <option value="سهل">{tx("easy")}</option>
                          <option value="متوسط">{tx("medium")}</option>
                          <option value="تحدي وصعب">{tx("challenging")}</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <OfflineAiNotice />
                  <div className="flex gap-1 justify-end pt-1">
                    <Button variant="ghost" onClick={() => setIsAiModalOpen(false)}>{tx("cancel")}</Button>
                    <Button
                      onClick={handleGenerateWithAi}
                      disabled={isGeneratingAi || !aiTopic.trim()}
                      className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold gap-1 w-24"
                    >
                      <Sparkles className="size-5" />
                      {tx("generateQuestions")}
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Header Custom */}
        <div className="p-2 border-b bg-card flex justify-between items-center">
          <div className="flex items-center gap-4">
            <h2 className="text-2xl font-black text-primary-readable">
              {isEditing ? tx("editQuiz") : tx("newQuiz")}
            </h2>
            <div className="flex bg-muted p-2 rounded-xl">
              <button
                onClick={() => setActiveTab("edit")}
                className={`p-0.5 rounded-lg flex items-center gap-1 font-bold transition-all ${activeTab === 'edit' ? 'bg-card shadow-sm text-primary-readable' : 'text-muted-foreground'}`}
              >
                <Settings2 size={18} /> {tx("edit")}
              </button>
            </div>
          </div>
          <button onClick={() => onOpenChange(false)} className="bg-muted hover:bg-danger/15 hover:text-danger p-2 rounded-full transition-colors text-muted-foreground">
            <X size={24} />
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          <>
            {/* Basic Info */}
            <div className="space-y-2">
              <input
                type="text"
                className="w-full min-w-56 text-3xl font-black bg-transparent border-b-4 border-border focus:border-primary outline-none transition-all pb-4"
                value={title} onChange={(e) => setTitle(e.target.value)}
                placeholder={tx("quizTitle")}
              />
              <div className="flex flex-wrap gap-4 items-center">
                <div className="flex-1">
                  <textarea
                    className="w-full min-w-64 bg-card rounded-2xl border-2 border-border p-4 font-medium focus:border-primary outline-none"
                    rows={1} value={description} onChange={(e) => setDescription(e.target.value)}
                    placeholder={tx("shortDescription")}
                  />
                </div>
                <div className="flex flex-wrap gap-2 p-2 bg-primary/10 rounded-2xl border border-primary/30">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-primary-readable">
                    <Checkbox checked={shuffleQuestions} onCheckedChange={(c) => setShuffleQuestions(!!c)} />
                    {tx("shuffleQuestions")}
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-primary-readable">
                    <Checkbox checked={shuffleChoices} onCheckedChange={(c) => setShuffleChoices(!!c)} />
                    {tx("shuffleOptions")}
                  </label>
                </div>
                <div className="flex flex-wrap gap-2 p-2 bg-muted rounded-2xl">
                  <Button
                    variant="default"
                    size="normal"
                    onClick={() => setIsAiModalOpen(true)}
                    className="h-16 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-bold"
                  >
                    <Sparkles size={14} className="ml-4 text-primary-foreground" /> {tx("generateAi")} 🪄
                  </Button>
                  <Button variant="outline" size="normal" onClick={downloadTemplate} className="h-16 text-xs">
                    <Clock size={6} /> {tx("downloadTemplate")}
                  </Button>
                  <Button variant="outline" size="normal" onClick={() => fileInputRef.current?.click()} className="h-16 text-xs">
                    <Upload size={6} /> {tx("importExcel")}
                  </Button>
                  <input ref={fileInputRef} type="file" accept=".xlsx, .xls" className="hidden" onChange={handleFileUpload} />
                  <Button variant="outline" size="normal" onClick={exportToExcel} className="h-16 text-xs">
                    <LayoutDashboard size={6} /> {tx("exportQuestions")}
                  </Button>
                </div>
              </div>
            </div>

            {/* Questions Editor */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-black text-foreground">{tx("questions2")} ({questions.length})</h3>
                <div className="flex gap-8">
                  <button
                    onClick={() => setIsAiModalOpen(true)}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground p-4 rounded-2xl font-bold flex items-center gap-4 text-sm shadow-sm transition-all active:scale-95"
                  >
                    <Sparkles size={16} /> {tx("generateAi")}
                  </button>
                  <button onClick={addQuestion} className="bg-primary hover:bg-primary/90 text-primary-foreground p-4 rounded-2xl font-black shadow-sm flex items-center gap-4 transition-transform active:scale-95">
                    <Plus size={20} /> {tx("addQuestion")}
                  </button>
                </div>
              </div>

              <Accordion type="multiple" className="space-y-2">
                {questions.map((q, idx) => (
                  <AccordionItem key={q.id} value={q.id} className="border-2 border-border rounded-2xl overflow-hidden bg-card shadow-sm">
                    <div className="flex items-center px-4 py-2 bg-muted">
                      <span className="w-16 h-12 rounded-full bg-muted flex items-center justify-center font-black text-muted-foreground">{idx + 1}</span>
                      <AccordionTrigger className="flex-1 px-2 hover:no-underline">
                        <span className="font-bold text-lg text-right truncate max-w-50">{q.text || tx("newQuestionAddText")}</span>
                      </AccordionTrigger>
                      <button onClick={() => setQuestions(questions.filter((_, i) => i !== idx))} className="text-muted-foreground hover:text-danger px-4"><Trash2 size={20} /></button>
                    </div>
                    <AccordionContent className="p-2 space-y-2 border-t border-border">
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-2">
                          <label className="text-sm font-black text-muted-foreground">{tx("questionType2")}</label>
                          <select
                            className="w-full p-2 rounded-xl border-2 border-border font-bold outline-none focus:border-primary"
                            value={q.type} onChange={(e) => updateQuestion(idx, { type: e.target.value as Question["type"] })}
                          >
                            <option value="multiple-choice">{tx("multipleChoice")}</option>
                            <option value="true-false">{tx("trueFalse")}</option>
                          </select>
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-black text-muted-foreground">{tx("timeSeconds")}</label>
                          <div className="flex items-center gap-2 bg-muted p-2 rounded-xl">
                            <Clock size={12} className="text-muted-foreground" />
                            <input type="number" className="bg-transparent font-bold w-full outline-none" value={q.timeLimit} onChange={(e) => updateQuestion(idx, { timeLimit: +e.target.value })} />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-sm font-black text-muted-foreground">{tx("questionText")}</label>
                        <textarea
                          className="w-full p-2 rounded-xl border-2 border-border font-bold focus:border-primary outline-none"
                          value={q.text} onChange={(e) => updateQuestion(idx, { text: e.target.value })}
                          placeholder={tx("whatIsTheQuestion")}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {q.choices.map((choice, cIdx) => (
                          <div key={cIdx} className={`flex items-center gap-0.5 p-0.5 rounded-2xl transition-all border-2 ${q.correctAnswer === cIdx ? 'border-success bg-success/10 shadow-sm' : 'border-transparent bg-muted'}`}>
                            <div className={`w-8 h-8 rounded-lg ${COLORS[cIdx]} flex items-center justify-center text-foreground font-black`}>
                              {String.fromCharCode(65 + cIdx)}
                            </div>
                            <input
                              type="text" className="flex-1 bg-transparent p-2 font-bold outline-none"
                              value={choice} onChange={(e) => {
                                const newChoices = [...q.choices];
                                newChoices[cIdx] = e.target.value;
                                updateQuestion(idx, { choices: newChoices });
                              }}
                              disabled={q.type === 'true-false'}
                              placeholder={tx("optionN", { n: cIdx + 1 })}
                            />
                            <button
                              onClick={() => updateQuestion(idx, { correctAnswer: cIdx })}
                              className={`p-0.5 rounded-xl transition-all ${q.correctAnswer === cIdx ? 'bg-success text-success-foreground' : 'bg-muted text-muted-foreground'}`}
                            >
                              <Check size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
          </>
        </div>

        {/* Footer */}
        <div className="p-2 border-t bg-card flex justify-end gap-4">
          <button onClick={() => onOpenChange(false)} className="p-4 font-black text-muted-foreground hover:bg-muted rounded-2xl transition-colors">{tx("cancel")}</button>
          <button
            onClick={validateAndSubmit}
            disabled={isSubmitting}
            className="p-4 bg-primary text-primary-foreground rounded-2xl font-black shadow-sm dark:shadow-none hover:scale-105 active:scale-95 disabled:opacity-50 transition-all"
          >
            {isSubmitting ? tx("saving") : (isEditing ? tx("saveChanges") : tx("publishQuiz"))}
          </button>
        </div>
      </motion.div>
    </div>,
    document.body
  )
}

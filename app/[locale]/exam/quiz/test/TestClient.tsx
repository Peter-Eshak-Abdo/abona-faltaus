"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase"
import {
  createQuiz,
  updateQuiz,
  startQuiz,
  joinQuizAsGroup,
  submitResponse,
  endQuiz,
  subscribeToGameState
} from "@/lib/supabase-utils";
import { errorMessage } from "@/lib/error-message";

export default function FullTestPage() {
  const [log, setLog] = useState<string[]>([]);

  const addLog = (msg: string) => {
    const time = new Date().toLocaleTimeString();
    setLog((prev) => [...prev, `[${time}] ${msg}`]);
    console.log(msg); // للطباعة في الـ Console أيضاً
  };

  const runFullTest = async () => {
    try {
      addLog("🚀 بدأ اختبار دورة الحياة الكاملة...");
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("يجب تسجيل الدخول أولاً!");

      // 1. إنشاء المسابقة
      addLog("⏳ 1. جاري إنشاء مسابقة...");
      const res = await createQuiz({
        title: "مسابقة الأبطال (اختبار)",
        description: "مسابقة لتجربة النظام الكامل",
        questions: [{
          id: "q1", type: "multiple-choice", text: "ما هي عاصمة مصر؟",
          choices: ["الإسكندرية", "القاهرة", "أسوان", "الأقصر"],
          correctAnswer: 1, timeLimit: 20
        }],
        shuffle_questions: false,
        shuffle_choices: false,
        created_by: user.id,
        created_at: "",
        deleted_at: null,
        is_deleted: false
      });
      const quizId = typeof res === "object" ? res.id : res;
      addLog(`✅ تم إنشاء المسابقة! ID: ${quizId}`);

      // 2. تعديل المسابقة
      addLog("⏳ 2. جاري تعديل المسابقة...");
      const updatedQuiz = await updateQuiz(quizId, { title: "مسابقة الأبطال (مُعدلة)" });
      addLog(`✅ تم التعديل! العنوان الجديد: ${updatedQuiz?.title || "تحذير: القيمة ما زالت undefined"}`);

      // 3. انضمام فريق
      addLog("⏳ 3. جاري دخول فريق...");
      const groupId = await joinQuizAsGroup(quizId, {
        groupName: "فريق النسور",
        members: ["بيتر", "أحمد", "مينا"],
        saintName: "مارجرجس",
      });
      addLog(`✅ تم إنشاء الفريق! ID: ${groupId}`);

      // إعداد المستمع (Listener) قبل بدء اللعبة
      subscribeToGameState(quizId, (state) => {
        addLog(`📡 (Real-time) حالة اللعبة تغيرت: IsActive=${state.is_active}, Question=${state.current_question_index}`);
      });

      // 4. بدء المسابقة
      addLog("⏳ 4. جاري بدء المسابقة...");
      await startQuiz(quizId);
      addLog(`✅ تم البدء بنجاح!`);

      // تأخير بسيط لمحاكاة وقت التفكير
      await new Promise(resolve => setTimeout(resolve, 2000));

      // 5. إرسال إجابة للفريق
      addLog("⏳ 5. جاري إرسال إجابة للفريق...");
      await submitResponse(quizId, groupId, {
        questionIndex: 0,
        choiceIndex: 1, // إجابة صحيحة (القاهرة)
        isCorrect: true,
        timeTaken: 5
      });
      addLog(`✅ تم تسجيل الإجابة بنجاح!`);

      // 6. إنهاء المسابقة
      addLog("⏳ 6. جاري إنهاء المسابقة...");
      await endQuiz(quizId);
      addLog(`✅ تم إنهاء المسابقة بنجاح! 🏁`);

    } catch (err) {
      addLog(`❌ حدث خطأ فادح: ${errorMessage(err)}`);
    }
  };

  return (
    <div className="p-4 font-sans bg-muted min-h-screen" dir="rtl">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-4 text-primary-readable">🧪 غرفة عمليات Supabase</h1>
        <p className="text-muted-foreground mb-4">هذه الصفحة تختبر الدورة الكاملة لإنشاء مسابقة، دخول فريق، والإجابة.</p>

        <button
          onClick={runFullTest}
          className="p-4 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl shadow-sm transition-all mb-4 flex items-center gap-4"
        >
          ▶️ تشغيل الاختبار الشامل (Run All)
        </button>

        <div className="bg-card text-success p-4 rounded-2xl h-[700px] overflow-y-auto font-mono text-sm border-4 border-border">
          {log.length === 0 && <span className="text-muted-foreground animate-pulse">في انتظار بدء الاختبار...</span>}
          {log.map((l, i) => (
            <div key={i} className={`mb-1 ${l.includes('❌') ? 'text-danger' : l.includes('✅') ? 'text-success' : l.includes('📡') ? 'text-primary-readable' : 'text-primary-readable'}`}>
              {l}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

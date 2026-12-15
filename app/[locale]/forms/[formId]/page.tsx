"use client";
import { useDraft } from "@/lib/use-draft";
import { serverMessage } from "@/lib/error-message";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import UnavailableCard from "@/components/UnavailableCard";
import { useTranslations } from "next-intl";

import React, { useState, useEffect, use } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Send,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { ChurchForm, FormAnswer } from "@/types/forms";

const ORTHODOX_THEMES = (tx: (key: string) => string) => ([
  { id: "burgundy", name: tx("burgundy"), headerBg: "bg-linear-to-r from-[#4A0012] via-[#6B1124] to-[#4A0012]", accent: "#4A0012", border: "border-[#4A0012]" },
  { id: "gold", name: tx("gold"), headerBg: "bg-linear-to-r from-[#735C00] via-[#D4AF37] to-[#735C00]", accent: "#D4AF37", border: "border-amber-500" },
  { id: "blue", name: tx("skyBlue"), headerBg: "bg-linear-to-r from-sky-900 via-blue-800 to-sky-950", accent: "#2563EB", border: "border-blue-600" },
]);

const NO_ANSWERS: Record<string, FormAnswer> = {};

export default function SubmitFormPage({
  params: paramsPromise,
}: {
  params: Promise<{ formId: string }>;
}) {
  const tx = useTranslations("Forms");
  const tr = useTranslations("Resilience");
  const params = use(paramsPromise);
  const formId = params.formId;

  const [form, setForm] = useState<ChurchForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers, clearAnswers] = useDraft<Record<string, FormAnswer>>(`form_${formId}`, NO_ANSWERS);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [activeFieldId, setActiveFieldId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [selectedThemeIndex, setSelectedThemeIndex] = useState(0);

  const currentTheme = ORTHODOX_THEMES(tx)[selectedThemeIndex];

  useEffect(() => {
    const controller = new AbortController();
    fetchWithTimeout(`/api/forms?id=${formId}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        setFailed(false);
        if (data.success && data.form) setForm(data.form);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [formId, attempt]);

  const handleAnswerChange = (fieldId: string, val: FormAnswer) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: val }));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!form || submitting) return;

    // Check required fields
    for (const f of form.fields || []) {
      if (f.required && (!answers[f.id] || answers[f.id].toString().trim() === "")) {
        toast.error(tx("answerRequired", { label: f.label }));
        setActiveFieldId(f.id);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetchWithTimeout("/api/forms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_response",
          formId,
          responses: answers,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setSubmitted(true);
        clearAnswers();
        toast.success(tx("yourResponseWasSent"));
      } else {
        toast.error(serverMessage(data.error, tx("yourResponseWasNotSent")));
      }
    } catch {
      toast.error(tr("keptDraft"), { duration: 15_000, action: { label: tr("retry"), onClick: () => void handleSubmit() } });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#4A0012]" />
        <p className="text-xs font-semibold text-stone-500">{tx("openingTheForm")}</p>
      </div>
    );
  }

  if (!form) {
    return <UnavailableCard what="form" reason={failed ? "offline" : "missing"} onRetry={() => { setLoading(true); setAttempt((n) => n + 1); }} />;
  }

  return (
    <div className="min-h-screen bg-[#F0EBF8]/60 dark:bg-neutral-950 py-4 px-2 sm:px-4 font-sans">
      <div className="max-w-2xl mx-auto space-y-2">
        {/* Google Forms Top Theme Banner */}
        <div className={cn("w-full h-36 sm:h-44 rounded-2xl sm:rounded-3xl shadow-md relative overflow-hidden flex items-end p-4 transition-all duration-500", currentTheme.headerBg)}>
          {/* Subtle Coptic Cross pattern watermark */}
          <div className="absolute inset-0 opacity-10 flex items-center justify-around pointer-events-none text-white text-7xl font-serif">
            <span>☦</span>
            <span>✝</span>
            <span>☦</span>
          </div>

          {/* Theme switcher pill */}
          <div className="absolute top-4 left-4 bg-black/40 backdrop-blur-md rounded-full px-2 py-2 flex items-center gap-2 z-10">
            {ORTHODOX_THEMES(tx).map((th, idx) => (
              <button
                key={th.id}
                type="button"
                onClick={() => setSelectedThemeIndex(idx)}
                title={th.name}
                className={cn(
                  "w-16 h-16 rounded-full border border-white/50 transition-all",
                  selectedThemeIndex === idx && "scale-125 ring-2 ring-white"
                )}
                style={{ backgroundColor: th.accent }}
              />
            ))}
          </div>

          <div className="relative z-10 text-white">
            <span className="text-[11px] font-bold uppercase tracking-wider bg-black/30 px-8 py-2 rounded-md backdrop-blur-xs">
              {tx("churchForm")}
            </span>
          </div>
        </div>

        {submitted ? (
          <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
            <Card className="rounded-2xl border-t-8 border-t-[#4A0012] bg-white dark:bg-neutral-900 shadow-sm p-4 text-center space-y-2">
              <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-24 h-24" />
              </div>
              <h2 className="text-xl font-bold text-stone-900 dark:text-white">
                {tx("yourResponseIsRecorded")}
              </h2>
              <p className="text-xs text-stone-500 dark:text-neutral-400 max-w-sm mx-auto leading-relaxed">
                {tx("thanksFor", { title: form.title })}
              </p>
              <Button
                onClick={() => {
                  setSubmitted(false);
                }}
                variant="outline"
                className="text-xs font-bold rounded-xl mt-2"
              >
                {tx("sendAnotherResponse")}
              </Button>
            </Card>
          </motion.div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-2 pb-8">
            {/* Title Card (Google Forms Style with top accent strip) */}
            <Card className="rounded-2xl border border-stone-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm overflow-hidden border-t-8 border-t-[#4A0012]">
              <CardContent className="p-4 sm:p-6 space-y-2">
                <h1 className="text-2xl sm:text-3xl font-black text-stone-900 dark:text-white">
                  {form.title}
                </h1>
                {form.description && (
                  <p className="text-xs sm:text-sm text-stone-600 dark:text-neutral-300 leading-relaxed pt-4">
                    {form.description}
                  </p>
                )}
                <div className="pt-2 border-t border-stone-100 dark:border-neutral-800 text-[11px] text-rose-600 font-bold">
                  * {tx("requiredMark")}
                </div>
              </CardContent>
            </Card>

            {/* Questions Cards (One floating card per question, Google Forms style) */}
            {(form.fields || []).map((field, idx: number) => {
              const isFocused = activeFieldId === field.id;
              return (
                <div
                  key={field.id}
                  onClick={() => setActiveFieldId(field.id)}
                  className={cn(
                    "p-4 sm:p-6 rounded-2xl bg-white dark:bg-neutral-900 border transition-all duration-200 shadow-xs relative",
                    isFocused
                      ? "border-[#4A0012] dark:border-amber-500 ring-1 ring-[#4A0012]/20 border-r-4 border-r-[#4A0012]"
                      : "border-stone-200 dark:border-neutral-800 hover:border-stone-300"
                  )}
                >
                  <label className="block text-sm font-bold text-stone-900 dark:text-white mb-4">
                    <span>{idx + 1}. {field.label}</span>
                    {field.required && <span className="text-rose-600 ms-4 font-black">*</span>}
                  </label>

                  {/* Question Inputs according to field type */}
                  {field.type === "paragraph" ? (
                    <Textarea
                      aria-label={field.label}
                      value={answers[field.id] || ""}
                      onChange={(e) => handleAnswerChange(field.id, e.target.value)}
                      onFocus={() => setActiveFieldId(field.id)}
                      placeholder={tx("yourLongAnswer")}
                      className="min-h-[90px] rounded-xl text-xs bg-stone-50 dark:bg-neutral-800/60 border-stone-200 dark:border-neutral-700 resize-none"
                    />
                  ) : field.type === "multiple_choice" && field.options && field.options.length > 0 ? (
                    <div className="space-y-2">
                      {field.options.map((opt: string, oIdx: number) => (
                        <label
                          key={oIdx}
                          className="flex items-center gap-2 p-2 rounded-xl hover:bg-stone-50 dark:hover:bg-neutral-800/60 cursor-pointer text-xs font-semibold text-stone-800 dark:text-neutral-200 transition"
                        >
                          <input
                            type="radio"
                            name={field.id}
                            value={opt}
                            checked={answers[field.id] === opt}
                            onChange={(e) => handleAnswerChange(field.id, e.target.value)}
                            className="w-16 h-16 text-[#4A0012] focus:ring-[#4A0012] cursor-pointer"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  ) : field.type === "rating" ? (
                    <div className="flex items-center gap-2 pt-4">
                      {[1, 2, 3, 4, 5].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => handleAnswerChange(field.id, num)}
                          className={cn(
                            "w-12 h-12 rounded-xl text-sm font-bold border transition",
                            answers[field.id] === num
                              ? "bg-[#4A0012] text-white border-[#4A0012] shadow-sm"
                              : "bg-stone-50 dark:bg-neutral-800 text-stone-700 dark:text-neutral-300 border-stone-200 dark:border-neutral-700 hover:bg-stone-100"
                          )}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                  ) : (
                    /* Default Short text */
                    <Input
                      type="text"
                      aria-label={field.label}
                      value={answers[field.id] || ""}
                      onChange={(e) => handleAnswerChange(field.id, e.target.value)}
                      onFocus={() => setActiveFieldId(field.id)}
                      placeholder={tx("yourAnswer")}
                      className="rounded-xl text-xs bg-stone-50 dark:bg-neutral-800/60 border-stone-200 dark:border-neutral-700 h-12"
                    />
                  )}
                </div>
              );
            })}

            {/* Bottom Actions Bar (Mobile Friendly) */}
            <div className="flex items-center justify-between pt-2">
              <Button
                type="submit"
                disabled={submitting}
                className="bg-[#4A0012] hover:bg-[#6B1124] text-amber-100 font-bold px-6 py-2 text-xs rounded-xl shadow-md h-8 gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-14 h-14 animate-spin" />
                    <span>{tx("sending")}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-14 h-14" />
                    <span>{tx("submit")}</span>
                  </>
                )}
              </Button>

              <button
                type="button"
                onClick={clearAnswers}
                className="text-xs text-stone-500 hover:text-stone-800 dark:hover:text-white font-medium"
              >
                {tx("clearForm")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

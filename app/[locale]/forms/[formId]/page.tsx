"use client";
import PageSkeleton from "@/components/loading/PageSkeleton";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { useDraft } from "@/lib/use-draft";
import { serverMessage } from "@/lib/error-message";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { sendOrQueue } from "@/lib/offline/background-sync";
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
import { toast } from "@/lib/toast";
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
  const tOutbox = useTranslations("Outbox");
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
      const result = await sendOrQueue({ kind: "form", url: "/api/forms", body: { action: "submit_response", formId, responses: answers } });
      if (result.status === "queued") {
        setSubmitted(true);
        clearAnswers();
        toast.success(tOutbox("queued"));
        return;
      }
      const data = await result.response.json();
      if (result.status === "sent" && data.success) {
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
    return <PageSkeleton variant="form" width="md" title={tx("churchForm")} />;
  }

  if (!form) {
    return <UnavailableCard what="form" reason={failed ? "offline" : "missing"} onRetry={() => { setLoading(true); setAttempt((n) => n + 1); }} />;
  }

  return (
    <>
      <PageHeader title={form.title} subtitle={tx("churchForm")} width="md" sticky={false} />
      <PageShell width="md" className="space-y-3">
        {/* The banner colours belong to the form: the person who answers picks one. */}
        <div className={cn("relative flex h-28 items-end overflow-hidden rounded-2xl p-3 shadow-sm transition-colors duration-500 sm:h-36", currentTheme.headerBg)}>
          <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-around text-7xl text-white opacity-15">
            <span>☦</span>
            <span>✝</span>
            <span>☦</span>
          </div>
          <div className="relative z-10 flex gap-1 rounded-full bg-black/40 p-1">
            {ORTHODOX_THEMES(tx).map((th, idx) => (
              <button
                key={th.id}
                type="button"
                onClick={() => setSelectedThemeIndex(idx)}
                title={th.name}
                aria-label={th.name}
                aria-pressed={selectedThemeIndex === idx}
                className="grid size-9 place-items-center rounded-full aria-pressed:ring-2 aria-pressed:ring-white"
              >
                <span aria-hidden className="size-6 rounded-full border border-white/60" style={{ backgroundColor: th.accent }} />
              </button>
            ))}
          </div>
        </div>

        {submitted ? (
          <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
            <Card className="rounded-2xl border-t-8 border-t-primary bg-card shadow-sm p-4 text-center space-y-2">
              <div className="w-16 h-16 rounded-full bg-success/10 text-success mx-auto flex items-center justify-center">
                <CheckCircle2 className="size-6" />
              </div>
              <h2 className="text-xl font-bold text-foreground">
                {tx("yourResponseIsRecorded")}
              </h2>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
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
            <Card className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden border-t-8 border-t-primary">
              <CardContent className="p-4 sm:p-6 space-y-2">
                <h2 className="font-heading text-2xl font-bold sm:text-3xl">{form.title}</h2>
                {form.description && (
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed pt-4">
                    {form.description}
                  </p>
                )}
                <div className="pt-2 border-t border-border text-xs text-danger font-bold">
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
                    "p-4 sm:p-6 rounded-2xl bg-card border transition-all duration-200 shadow-xs relative",
                    isFocused
                      ? "border-primary ring-1 ring-ring border-s-4 border-s-primary"
                      : "border-border hover:border-border"
                  )}
                >
                  <label className="block text-sm font-bold text-foreground mb-4">
                    <span>{idx + 1}. {field.label}</span>
                    {field.required && <span className="text-danger ms-4 font-black">*</span>}
                  </label>

                  {/* Question Inputs according to field type */}
                  {field.type === "paragraph" ? (
                    <Textarea
                      aria-label={field.label}
                      value={answers[field.id] || ""}
                      onChange={(e) => handleAnswerChange(field.id, e.target.value)}
                      onFocus={() => setActiveFieldId(field.id)}
                      placeholder={tx("yourLongAnswer")}
                      className="min-h-24"
                    />
                  ) : field.type === "multiple_choice" && field.options && field.options.length > 0 ? (
                    <div className="space-y-2">
                      {field.options.map((opt: string, oIdx: number) => (
                        <label
                          key={oIdx}
                          className="flex items-center gap-3 min-h-11 px-3 rounded-xl hover:bg-muted cursor-pointer text-base font-medium text-foreground transition"
                        >
                          <input
                            type="radio"
                            name={field.id}
                            value={opt}
                            checked={answers[field.id] === opt}
                            onChange={(e) => handleAnswerChange(field.id, e.target.value)}
                            className="size-5 cursor-pointer accent-primary"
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
                              ? "bg-primary text-primary-foreground border-transparent shadow-sm"
                              : "bg-muted text-foreground border-border hover:bg-muted"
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
                      className="h-12"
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
                className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold px-6"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-5 animate-spin" />
                    <span>{tx("sending")}</span>
                  </>
                ) : (
                  <>
                    <Send className="size-5" />
                    <span>{tx("submit")}</span>
                  </>
                )}
              </Button>

              <button
                type="button"
                onClick={clearAnswers}
                className="min-h-11 px-3 text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                {tx("clearForm")}
              </button>
            </div>
          </form>
        )}
      </PageShell>
    </>
  );
}

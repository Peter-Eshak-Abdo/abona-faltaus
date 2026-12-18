"use client";
import PageSkeleton, { SectionSkeleton } from "@/components/loading/PageSkeleton";
import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { EmptyState } from "@/components/shell/States";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import { copyWithToast } from "@/lib/share";
import { dateLocale } from "@/lib/date-locale";
import { useLocale, useTranslations } from "next-intl";

import React, { useState, useEffect, useEffectEvent, useMemo } from "react";
import {
  ClipboardList,
  Plus,
  Trash2,
  Share2,
  Users,
  BarChart3,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  HelpCircle,
  Clock,
  ChevronRight,
  ChevronLeft,
  Printer,
  UserCheck
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/lib/toast";
import { supabase } from "@/lib/supabase";
import { fetchJsonOnce, invalidateFetchOnce } from "@/lib/dedupe-fetch";
import type { User } from "@supabase/supabase-js";
import type { ChurchForm, ChurchFormResponse, FormField } from "@/types/forms";
import { useModalA11y } from "@/lib/use-modal-a11y";

export default function ChurchFormsDashboardPage() {
  const tx = useTranslations("Forms");
  const locale = useLocale();
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // States
  const [forms, setForms] = useState<ChurchForm[]>([]);
  const [selectedForm, setSelectedForm] = useState<ChurchForm | null>(null);
  const [responses, setResponses] = useState<ChurchFormResponse[]>([]);
  const [loadingResponses, setLoadingResponses] = useState(false);
  const [dashboardTab, setDashboardTab] = useState<"summary" | "individual">("summary");
  const [individualIndex, setIndividualIndex] = useState(0);

  // Field response analytics
  const fieldAnalytics = useMemo(() => {
    if (!selectedForm || responses.length === 0) return {};
    const stats: Record<string, Record<string, number>> = {};
    selectedForm.fields?.forEach((f) => {
      stats[f.id] = {};
      responses.forEach((r) => {
        const val = r.responses[f.id];
        if (val !== undefined && val !== null && val !== "") {
          const strVal = String(val);
          stats[f.id][strVal] = (stats[f.id][strVal] || 0) + 1;
        }
      });
    });
    return stats;
  }, [selectedForm, responses]);

  // Modal create
  const [showCreateModal, setShowCreateModal] = useState(false);
  const createDialogRef = useModalA11y(() => setShowCreateModal(false), tx("createAForm"));
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [fields, setFields] = useState<FormField[]>([
    { id: "f1", label: tx("fullName"), type: "text", required: true },
    { id: "f2", label: tx("phoneWhatsApp"), type: "text", required: true },
    { id: "f3", label: tx("notesOrQuestions"), type: "paragraph", required: false },
  ]);
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);

  // Collaborator Admin modal
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [isAddingAdmin, setIsAddingAdmin] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user || null);
      setAuthLoading(false);
    });
  }, []);

  const fetchServantForms = async () => {
    if (!user) return;
    try {
      // Identity comes from the session cookie on the server; user.id only keys the client cache.
      const data = await fetchJsonOnce<{ success?: boolean; forms?: ChurchForm[] }>(`/api/forms?mine=1#${user.id}`);
      if (data.success && data.forms) {
        setForms(data.forms || []);
        if (data.forms.length > 0 && !selectedForm) {
          loadFormResponses(data.forms[0]);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchServantFormsEvent = useEffectEvent(fetchServantForms);
  useEffect(() => {
    if (user?.id) {
      fetchServantFormsEvent();
    }
  }, [user?.id]);

  const loadFormResponses = async (form: ChurchForm) => {
    setSelectedForm(form);
    setLoadingResponses(true);
    try {
      const res = await fetchWithTimeout(`/api/forms?id=${form.id}`);
      const data = await res.json();
      if (data.success) {
        setResponses(data.responses || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingResponses(false);
    }
  };

  const handleAddField = () => {
    const newId = `f_${Date.now()}`;
    setFields((prev) => [
      ...prev,
      { id: newId, label: tx("newQuestion"), type: "text", required: false },
    ]);
  };

  const handleRemoveField = (id: string) => {
    setFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleCreateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!title.trim()) {
      toast.error(tx("pleaseEnterAFormTitle"));
      return;
    }

    setIsSubmittingForm(true);
    try {
      const res = await fetchWithTimeout("/api/forms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_form",
          title: title.trim(),
          description: description.trim(),
          fields,
          adminCollaborators: [user.email],
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(tx("formCreated"));
        setShowCreateModal(false);
        setTitle("");
        setDescription("");
        invalidateFetchOnce("/api/forms?mine=1");
        fetchServantForms();
      } else {
        toast.error(data.error || tx("theFormCouldNotBeCreated"));
      }
    } catch {
      toast.error(tx("somethingWentWrongWhileCreatingThe"));
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const handleAddCollaborator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminEmail.trim() || !selectedForm) return;

    setIsAddingAdmin(true);
    try {
      const res = await fetchWithTimeout("/api/forms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_admin",
          formId: selectedForm.id,
          newAdminEmail: newAdminEmail.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(tx("adminAdded", { email: newAdminEmail }));
        setSelectedForm((prev) => (prev ? { ...prev, admin_collaborators: data.admins } : prev));
        setNewAdminEmail("");
      } else {
        toast.error(data.error || tx("theSupervisorCouldNotBeAdded"));
      }
    } catch {
      toast.error(tx("theSupervisorCouldNotBeAdded"));
    } finally {
      setIsAddingAdmin(false);
    }
  };

  // تصدير كـ Excel (CSV UTF-8)
  const exportToExcel = () => {
    if (!selectedForm || responses.length === 0) {
      toast.error(tx("thereAreNoResponsesToExport"));
      return;
    }

    const formFields = selectedForm.fields || [];
    const headers = [tx("submittedOn"), ...formFields.map((f) => f.label)];
    const rows = responses.map((r) => {
      const dateStr = new Date(r.submitted_at).toLocaleString(dateLocale(locale));
      const answers = formFields.map((f) => `"${String(r.responses[f.id] ?? "").replace(/"/g, '""')}"`);
      return [`"${dateStr}"`, ...answers].join(",");
    });

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `${selectedForm.title}_${tx("responsesFile")}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(tx("excelFileExported"));
  };

  // تصدير كـ PDF عبر الطباعة المنظمة
  const exportToPdf = () => {
    window.print();
  };

  const copyShareLink = (id: string) => {
    const fullUrl = `${window.location.origin}/forms/${id}`;
    void copyWithToast(fullUrl, tx("formLinkCopiedReadyToShare"));
  };

  if (authLoading) {
    return <PageSkeleton variant="list" width="xl" title={tx("serviceFormsAndSurveys")} />;
  }

  return (
    <>
      <PageHeader
        title={tx("serviceFormsAndSurveys")}
        subtitle={tx("createFormsShareLinksReadThe")}
        width="xl"
        actions={
          <Button onClick={() => setShowCreateModal(true)} aria-label={tx("newForm")} className="size-11 rounded-full px-0 sm:w-auto sm:px-4">
            <Plus aria-hidden /> <span className="hidden sm:inline">{tx("newForm")}</span>
          </Button>
        }
      />
      <PageShell width="xl" className="space-y-4">
      {/* Main Grid: Forms list + Dashboard */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Left: Active Forms list */}
        <div className="space-y-2">
          <h2 className="text-sm font-bold text-foreground flex items-center gap-1">
            <ClipboardList className="size-5 text-primary-readable" />
            <span>{tx("yourForms", { count: forms.length })}</span>
          </h2>

          {forms.length === 0 ? (
            <EmptyState
              icon={<ClipboardList />}
              title={tx("youHaveNoFormsYet")}
              action={<Button onClick={() => setShowCreateModal(true)}>{tx("createYourFirstForm")}</Button>}
            />
          ) : (
            <div className="space-y-6">
              {forms.map((f) => {
                const isSelected = selectedForm?.id === f.id;
                return (
                  <Card
                    key={f.id}
                    onClick={() => loadFormResponses(f)}
                    className={`rounded-2xl p-3 transition cursor-pointer border ${
                      isSelected
                        ? "border-primary bg-primary/10 ring-1 ring-ring"
                        : "border-border bg-card hover:border-primary"
                    } shadow-xs`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xs font-bold text-foreground truncate">{f.title}</h3>
                      <Badge variant="outline" className={`text-xs ${isSelected ? "text-primary-readable border-primary" : "text-success border-success/30"}`}>
                        {isSelected ? tx("selected") : tx("active")}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
                      <span>{tx("questionsN", { count: f.fields?.length || 0 })}</span>
                      <span className="flex items-center gap-2">
                        <Users className="size-5" />
                        {tx("adminsN", { count: f.admin_collaborators?.length || 1 })}
                      </span>
                    </div>
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        copyShareLink(f.id);
                      }}
                      className="w-full bg-muted hover:bg-primary/15 text-foreground rounded-xl text-xs font-bold"
                    >
                      <Share2 className="size-4" />
                      {tx("copyLinkToShare")}
                    </Button>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Responses Analytics & Admin Collaborators */}
        <div className="lg:col-span-2 space-y-2">
          {selectedForm ? (
            <>
              {/* Form Dashboard Header */}
              <Card className="rounded-2xl border-border bg-card p-4 shadow-xs space-y-2">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-border pb-2">
                  <div>
                    <h2 className="text-lg font-bold text-foreground">{selectedForm.title}</h2>
                    <p className="text-xs text-muted-foreground mt-2">{selectedForm.description || tx("serviceForm")}</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={exportToExcel}
                      className="bg-success hover:bg-success/90 text-success-foreground rounded-xl text-xs font-bold flex items-center gap-2"
                    >
                      <FileSpreadsheet className="size-5" />
                      <span>{tx("exportExcel")}</span>
                    </Button>

                    <Button
                      onClick={exportToPdf}
                      variant="outline"
                      className="rounded-xl text-xs font-bold flex items-center gap-2"
                    >
                      <FileText className="size-5" />
                      <span>{tx("exportPDF")}</span>
                    </Button>
                  </div>
                </div>

                {/* Admins & Collaborators Section */}
                <div className="bg-muted p-2 rounded-2xl border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground flex items-center gap-2">
                      <ShieldCheck className="size-5 text-primary-readable" />
                      {tx("formSupervisors")}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(selectedForm.admin_collaborators || []).map((adminEmail: string, idx: number) => (
                      <Badge key={idx} variant="secondary" className="text-xs font-mono">
                        {adminEmail}
                      </Badge>
                    ))}
                  </div>

                  <form onSubmit={handleAddCollaborator} className="flex gap-2 pt-2">
                    <Input
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      placeholder={tx("servantSEMail")}
                      className="text-xs rounded-xl h-10"
                      dir="ltr"
                    />
                    <Button
                      type="submit"
                      disabled={isAddingAdmin || !newAdminEmail.trim()}
                      className="bg-card hover:bg-muted text-foreground text-xs rounded-xl h-10 font-bold px-2 shrink-0"
                    >
                      {isAddingAdmin ? tx("adding") : tx("addSupervisor")}
                    </Button>
                  </form>
                </div>
              </Card>

              {/* Google Forms Style Dashboard: Summary & Individual Tabs */}
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2 border-b border-border pb-2">
                  <div className="flex items-center gap-1 bg-muted p-1 rounded-2xl">
                    <button
                      type="button"
                      onClick={() => setDashboardTab("summary")}
                      className={`px-1 py-0.5 rounded-xl text-xs font-bold transition-all flex items-center gap-0.5 ${
                        dashboardTab === "summary"
                          ? "bg-card text-primary-readable shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <BarChart3 className="size-5" />
                      <span>{tx("summaryN", { count: responses.length })}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDashboardTab("individual")}
                      disabled={responses.length === 0}
                      className={`px-1 py-0.5 rounded-xl text-xs font-bold transition-all flex items-center gap-0.5 ${
                        dashboardTab === "individual"
                          ? "bg-card text-primary-readable shadow-xs"
                          : "text-muted-foreground hover:text-foreground disabled:opacity-40"
                      }`}
                    >
                      <UserCheck className="size-5" />
                      <span>{tx("individualResponses")}</span>
                    </button>
                  </div>

                  {dashboardTab === "individual" && responses.length > 0 && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        onClick={() => window.print()}
                        className="rounded-xl text-xs h-12 gap-4 border-border"
                      >
                        <Printer className="size-5" />
                        <span>{tx("printResponse")}</span>
                      </Button>
                      <div className="flex items-center gap-4 text-xs font-bold text-muted-foreground">
                        <button
                          type="button"
                          onClick={() => setIndividualIndex((i) => Math.max(0, i - 1))}
                          disabled={individualIndex === 0}
                          className="p-2 rounded-lg border border-border hover:bg-muted disabled:opacity-30"
                        >
                          <ChevronRight className="ltr:rotate-180 size-5" />
                        </button>
                        <span>
                          {tx("nOf", { n: individualIndex + 1, total: responses.length })}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIndividualIndex((i) => Math.min(responses.length - 1, i + 1))}
                          disabled={individualIndex >= responses.length - 1}
                          className="p-2 rounded-lg border border-border hover:bg-muted disabled:opacity-30"
                        >
                          <ChevronLeft className="ltr:rotate-180 size-5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {loadingResponses ? (
                  <SectionSkeleton variant="reader" count={2} label={tx("loadingResponses")} />
                ) : responses.length === 0 ? (
                  <Card className="rounded-2xl p-6 text-center border-border bg-card">
                    <HelpCircle className="size-5 text-foreground mx-auto mb-2" />
                    <h4 className="text-sm font-bold text-foreground">{tx("noResponsesYet")}</h4>
                    <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-2">
                      {tx("shareTheLinkAndResponsesWill")}
                    </p>
                  </Card>
                ) : dashboardTab === "summary" ? (
                  /* Summary Analytics View */
                  <div className="space-y-2">
                    {/* KPI Summary Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <div className="bg-primary/10 border border-primary/30 rounded-2xl p-2 text-center">
                        <span className="text-xs font-bold text-primary-readable block">{tx("totalResponses")}</span>
                        <span className="text-2xl font-black text-primary-readable">{responses.length}</span>
                      </div>
                      <div className="bg-primary/10 border border-primary/30 rounded-2xl p-2 text-center">
                        <span className="text-xs font-bold text-primary-readable block">{tx("questions")}</span>
                        <span className="text-2xl font-black text-primary-readable">{selectedForm.fields?.length || 0}</span>
                      </div>
                      <div className="bg-success/10 border border-success/30 rounded-2xl p-2 text-center col-span-2 sm:col-span-1">
                        <span className="text-xs font-bold text-success block">{tx("formStatus")}</span>
                        <span className="text-sm font-bold text-success mt-4 block">{tx("openForResponses")}</span>
                      </div>
                    </div>

                    {/* Per-field Analytics Breakdown */}
                    <div className="space-y-2">
                      {(selectedForm.fields || []).map((field, idx: number) => {
                        const fieldStats = fieldAnalytics[field.id] || {};
                        const totalAnswers = Object.values(fieldStats).reduce((a, b) => a + b, 0);

                        return (
                          <Card key={field.id} className="rounded-2xl border-border bg-card p-4 shadow-xs space-y-3">
                            <div className="flex items-center justify-between border-b border-border pb-2">
                              <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                                <span className="w-20 h-20 rounded-full bg-muted text-muted-foreground inline-flex items-center justify-center text-xs font-bold">
                                  {idx + 1}
                                </span>
                                <span>{field.label}</span>
                              </h4>
                              <span className="text-xs text-muted-foreground font-medium">
                                {tx("answersN", { count: totalAnswers })}
                              </span>
                            </div>

                            {field.type === "multiple_choice" || field.type === "rating" ? (
                              <div className="space-y-2 pt-2">
                                {Object.entries(fieldStats).map(([opt, count]) => {
                                  const pct = totalAnswers > 0 ? Math.round((count / totalAnswers) * 100) : 0;
                                  return (
                                    <div key={opt} className="space-y-1">
                                      <div className="flex items-center justify-between text-xs text-foreground">
                                        <span className="font-semibold">{opt}</span>
                                        <span className="font-bold text-muted-foreground text-xs">
                                          {count} ({pct}%)
                                        </span>
                                      </div>
                                      <div className="w-full bg-muted h-8 rounded-full overflow-hidden">
                                        <div
                                          className="bg-primary h-full rounded-full transition-all duration-500"
                                          style={{ width: `${pct}%` }}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="space-y-2 max-h-48 overflow-y-auto pr-4">
                                {responses
                                  .filter((r) => r.responses[field.id])
                                  .slice(0, 10)
                                  .map((r, i) => (
                                    <div
                                      key={r.id || i}
                                      className="text-xs bg-muted p-2 rounded-xl border border-border text-foreground"
                                    >
                                      {r.responses[field.id]}
                                    </div>
                                  ))}
                              </div>
                            )}
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* Individual Examinee View */
                  responses[individualIndex] && (
                    <Card className="rounded-2xl border-border bg-card p-3 shadow-xs space-y-3">
                      <div className="flex items-center justify-between border-b border-border pb-2 text-xs text-muted-foreground">
                        <span className="flex items-center gap-2 font-semibold text-muted-foreground">
                          <UserCheck className="size-4 text-primary-readable" />
                          <span>{tx("respondentN", { n: individualIndex + 1 })}</span>
                        </span>
                        <span className="flex items-center gap-2 text-xs">
                          <Clock className="w-3.5 h-3.5" />
                          {new Date(responses[individualIndex].submitted_at).toLocaleString(dateLocale(locale))}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {(selectedForm.fields || []).map((f) => (
                          <div
                            key={f.id}
                            className="bg-muted p-2 rounded-2xl border border-border space-y-1"
                          >
                            <span className="font-bold text-xs text-muted-foreground block">
                              {f.label}
                            </span>
                            <div className="text-sm font-semibold text-foreground">
                              {responses[individualIndex].responses[f.id] || (
                                <span className="text-muted-foreground italic font-normal text-xs">{tx("notAnswered")}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </Card>
                  )
                )}
              </div>
            </>
          ) : (
            <Card className="rounded-2xl p-6 text-center border-border bg-card">
              <ClipboardList className="size-5 text-muted-foreground mx-auto mb-2" />
              <h3 className="text-base font-bold text-foreground">{tx("chooseAFormToSeeIts")}</h3>
            </Card>
          )}
        </div>
      </div>

      {/* Modal: Create Form */}
      {showCreateModal && (
        <div ref={createDialogRef} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2">
          <div className="bg-card rounded-2xl max-w-xl w-full p-4 shadow-sm border border-border space-y-2 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-foreground">{tx("createANewForm")}</h3>

            <form onSubmit={handleCreateForm} className="space-y-2 text-right">
              <div>
                <label className="block text-xs font-bold text-foreground mb-2">
                  {tx("formTitle")}
                </label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={tx("eGPrepClassDetails2026")}
                  className="rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-2">
                  {tx("descriptionOptional")}
                </label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={tx("pleaseFillInYourDetailsSo")}
                  className="rounded-xl text-xs resize-none min-h-[60px]"
                />
              </div>

              {/* Fields Builder */}
              <div className="space-y-2 pt-2 border-t border-border">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground">{tx("questions2")}</span>
                  <Button
                    type="button"
                    onClick={handleAddField}
                    variant="outline"
                    className="rounded-xl text-xs flex items-center gap-2"
                  >
                    <Plus className="size-5" />
                    {tx("addQuestion")}
                  </Button>
                </div>

                <div className="space-y-2">
                  {fields.map((field) => (
                    <div key={field.id} className="flex gap-2 items-center bg-muted p-2 rounded-xl">
                      <Input
                        value={field.label}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFields((prev) =>
                            prev.map((f) => (f.id === field.id ? { ...f, label: val } : f))
                          );
                        }}
                        className="rounded-xl text-xs flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveField(field.id)}
                        className="text-muted-foreground hover:text-danger p-2"
                      >
                        <Trash2 className="size-5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  type="submit"
                  disabled={isSubmittingForm || !title.trim()}
                  className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-bold h-9"
                >
                  {isSubmittingForm ? tx("creating") : tx("createForm")}
                </Button>
                <Button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  variant="outline"
                  className="w-auto rounded-xl text-xs h-9"
                >
                  {tx("cancel")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      </PageShell>
    </>
  );
}

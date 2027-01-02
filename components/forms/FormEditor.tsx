"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import Field, { Select } from "@/components/shell/Field";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cleanFields, FIELD_TYPES, MAX_FIELDS, WITH_OPTIONS } from "@/lib/church-forms";
import { serverMessage } from "@/lib/error-message";
import { formsAction, FormsError } from "@/lib/forms-client";
import { toast } from "@/lib/toast";
import { useDraft } from "@/lib/use-draft";
import type { ChurchForm, FormField, FormFieldType } from "@/types/forms";

interface Draft {
  title: string;
  description: string;
  fields: FormField[];
}
const NOTHING: Draft = { title: "", description: "", fields: [] };
const newId = () => `f_${crypto.randomUUID().slice(0, 8)}`;
type Text = (key: string) => string;
const q = (label: string, type: FormFieldType, required = false, options?: string[]): FormField => ({ id: newId(), label, type, required, ...(options && { options }) });

/** Forms a service needs every month, ready to change. */
const TEMPLATES: Record<"trip" | "family" | "visit" | "opinion" | "blank", (t: Text) => FormField[]> = {
  trip: (t) => [q(t("q.name"), "text", true), q(t("q.phone"), "phone", true), q(t("q.parentPhone"), "phone"), q(t("q.birthday"), "date"), q(t("q.seats"), "number", true), q(t("q.notes"), "paragraph")],
  family: (t) => [q(t("q.childName"), "text", true), q(t("q.birthday"), "date", true), q(t("q.grade"), "text", true), q(t("q.parentName"), "text", true), q(t("q.parentPhone"), "phone", true), q(t("q.address"), "paragraph"), q(t("q.confessor"), "text")],
  visit: (t) => [q(t("q.name"), "text", true), q(t("q.phone"), "phone", true), q(t("q.visitKind"), "multiple_choice", true, [t("q.visitHome"), t("q.visitSick"), t("q.visitCall")]), q(t("q.bestTime"), "checkboxes", false, [t("q.morning"), t("q.afternoon"), t("q.evening")]), q(t("q.notes"), "paragraph")],
  opinion: (t) => [q(t("q.rate"), "rating", true), q(t("q.liked"), "paragraph"), q(t("q.better"), "paragraph")],
  blank: (t) => [q(t("q.name"), "text", true)],
};

/** A form being written (kept as a draft on the device) or changed. */
export default function FormEditor({ form, onDone, onCancel }: { form?: ChurchForm; onDone: (form: ChurchForm) => void; onCancel: () => void }) {
  const t = useTranslations("Forms");
  const [draft, setDraft, clearDraft] = useDraft<Draft>(`church-form-${form?.id ?? "new"}`, NOTHING);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  // The stored form until something is changed.
  const now: Draft = form && !draft.fields.length ? { title: form.title, description: form.description ?? "", fields: form.fields } : draft;
  const change = (next: Partial<Draft>) => setDraft({ ...now, ...next });
  const setField = (id: string, next: Partial<FormField>) => change({ fields: now.fields.map((f) => (f.id === id ? { ...f, ...next } : f)) });
  const move = (i: number, by: number) => {
    const fields = [...now.fields];
    [fields[i], fields[i + by]] = [fields[i + by], fields[i]];
    change({ fields });
  };

  if (!form && !now.fields.length)
    return (
      <SurfaceCard>
        <SectionHeading hint={t("templatesHint")}>{t("createANewForm")}</SectionHeading>
        <ul className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[]).map((k) => (
            <li key={k}>
              <button type="button" className="min-h-16 w-full rounded-xl border border-border px-4 py-3 text-start hover:border-primary hover:bg-muted" onClick={() => setDraft({ title: k === "blank" ? "" : t(`templates.${k}`), description: "", fields: TEMPLATES[k]((key) => t(key as never)) })}>
                <span className="block font-bold">{t(`templates.${k}`)}</span>
                <span className="block text-sm text-muted-foreground">{t(`templateHints.${k}`)}</span>
              </button>
            </li>
          ))}
        </ul>
        <Button type="button" variant="outline" className="mt-4 min-h-11" onClick={onCancel}>{t("cancel")}</Button>
      </SurfaceCard>
    );

  const needsOptions = (f: FormField) => WITH_OPTIONS.includes(f.type);
  const options = (f: FormField) => (f.options ?? []).filter((o) => o.trim());
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!now.title.trim() || !cleanFields(now.fields) || busy) return toast.error(t("checkTheForm"));
    setBusy(true);
    try {
      const { form: saved } = await formsAction<{ form: ChurchForm }>({ action: form ? "update_form" : "create_form", formId: form?.id, title: now.title, description: now.description, fields: now.fields.map((f) => ({ ...f, options: options(f) })) });
      clearDraft();
      toast.success(t(form ? "formSaved" : "formCreated"));
      onDone(saved);
    } catch (err) {
      toast.error(serverMessage(err instanceof FormsError ? err.message : "", t("formNotSaved")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <SurfaceCard className="grid gap-4">
        <SectionHeading hint={t("draftKept")}>{t(form ? "editForm" : "createANewForm")}</SectionHeading>
        <Field label={t("formTitle")} required error={tried && !now.title.trim() ? t("wrong.required") : undefined}>
          {(c) => <Input {...c} dir="auto" maxLength={200} value={now.title} onChange={(e) => change({ title: e.target.value })} placeholder={t("eGPrepClassDetails2026")} />}
        </Field>
        <Field label={t("descriptionOptional")}>{(c) => <Textarea {...c} dir="auto" maxLength={2000} value={now.description} onChange={(e) => change({ description: e.target.value })} placeholder={t("pleaseFillInYourDetailsSo")} />}</Field>
      </SurfaceCard>
      <ol className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {now.fields.map((f, i) => (
          <li key={f.id}>
            <SurfaceCard className="grid gap-3" data-testid="question-editor">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_13rem]">
                <Field label={t("questionN", { n: i + 1 })} required error={tried && !f.label.trim() ? t("wrong.required") : undefined}>{(c) => <Input {...c} dir="auto" maxLength={300} value={f.label} onChange={(e) => setField(f.id, { label: e.target.value })} />}</Field>
                <Field label={t("questionType")}>
                  {(c) => (
                    <Select {...c} value={f.type} onChange={(e) => setField(f.id, { type: e.target.value as FormFieldType })}>
                      {FIELD_TYPES.map((type) => <option key={type} value={type}>{t(`types.${type}`)}</option>)}
                    </Select>
                  )}
                </Field>
              </div>
              {needsOptions(f) && (
                <Field label={t("options")} hint={t("optionsHint")} error={tried && !options(f).length ? t("wrong.required") : undefined}>
                  {(c) => <Textarea {...c} dir="auto" rows={4} value={(f.options ?? []).join("\n")} onChange={(e) => setField(f.id, { options: e.target.value.split("\n").slice(0, 50) })} />}
                </Field>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-2 text-sm font-bold">
                  <input type="checkbox" className="size-5 accent-primary" checked={f.required} onChange={(e) => setField(f.id, { required: e.target.checked })} /> {t("required")}
                </label>
                <Button type="button" variant="ghost" className="size-11 px-0" disabled={i === 0} aria-label={t("moveUp", { n: i + 1 })} onClick={() => move(i, -1)}><ArrowUp aria-hidden /></Button>
                <Button type="button" variant="ghost" className="size-11 px-0" disabled={i === now.fields.length - 1} aria-label={t("moveDown", { n: i + 1 })} onClick={() => move(i, 1)}><ArrowDown aria-hidden /></Button>
                <Button type="button" variant="ghost" className="size-11 px-0 text-danger" disabled={now.fields.length === 1} aria-label={t("removeQuestion", { n: i + 1 })} onClick={() => change({ fields: now.fields.filter((x) => x.id !== f.id) })}><Trash2 aria-hidden /></Button>
              </div>
            </SurfaceCard>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" className="min-h-12" disabled={now.fields.length >= MAX_FIELDS} onClick={() => change({ fields: [...now.fields, q("", "text")] })}><Plus aria-hidden /> {t("addQuestion")}</Button>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-12 px-6" disabled={busy}>{busy ? t("saving") : t(form ? "saveForm" : "createForm")}</Button>
        <Button type="button" variant="outline" className="min-h-12" onClick={() => { clearDraft(); onCancel(); }}>{t("discard")}</Button>
      </div>
    </form>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Copy, ExternalLink, Lock, LockOpen, Pencil, Share2, Trash2, UserPlus, X } from "lucide-react";
import FormResponses from "@/components/forms/FormResponses";
import ConfirmDialog from "@/components/shell/ConfirmDialog";
import Field from "@/components/shell/Field";
import { SurfaceCard } from "@/components/shell/PageShell";
import { ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { serverMessage } from "@/lib/error-message";
import { formsAction, FormsError, readForm } from "@/lib/forms-client";
import { copyWithToast, shareOrCopy } from "@/lib/share";
import { toast } from "@/lib/toast";
import type { ChurchForm, ChurchFormResponse } from "@/types/forms";

/** One form of the servant: its link, its state, who helps with it, its answers. */
export default function FormPanel({ id, onEdit, onChanged, onDeleted }: { id: string; onEdit: (form: ChurchForm) => void; onChanged: (form: ChurchForm) => void; onDeleted: () => void }) {
  const t = useTranslations("Forms");
  const [data, setData] = useState<{ form: ChurchForm; responses: ChurchFormResponse[]; marks: boolean; owner: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const d = await readForm(id);
      setData({ form: d.form, responses: d.responses, marks: d.marks === true, owner: d.owner === true });
    } catch {
      setFailed(true);
    }
  }, [id]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  if (failed) return <ErrorState onRetry={() => void load()} />;
  if (!data) return <Skeleton className="h-64 w-full rounded-2xl" />;
  const { form } = data;
  const link = () => `${window.location.origin}/forms/${form.id}`;
  const fail = (err: unknown) => toast.error(serverMessage(err instanceof FormsError ? err.message : "", t("notChanged")));
  const apply = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    try {
      const answer = await formsAction<{ form?: ChurchForm; admins?: string[] }>({ ...body, formId: form.id });
      const next = answer.form ?? { ...form, admin_collaborators: answer.admins ?? form.admin_collaborators };
      setData({ ...data, form: next });
      onChanged(next);
      toast.success(done);
      return true;
    } catch (err) {
      fail(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <SurfaceCard className="grid gap-4 print:hidden">
        <div>
          <h2 className="font-heading break-words text-xl font-bold">{form.title}</h2>
          {form.description && <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{form.description}</p>}
          <p className="mt-1 text-sm font-bold">{form.is_active ? <span className="text-success">{t("openForResponses")}</span> : <span className="text-danger">{t("closed")}</span>}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" className="min-h-11" onClick={() => void shareOrCopy({ title: form.title, text: form.title, url: link() }).then((r) => r === "copied" && toast.success(t("formLinkCopiedReadyToShare")))}><Share2 aria-hidden /> {t("shareForm")}</Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => void copyWithToast(link(), t("formLinkCopiedReadyToShare"))}><Copy aria-hidden /> {t("copyLinkToShare")}</Button>
          <Button asChild variant="outline" className="min-h-11"><Link href={`/forms/${form.id}`}><ExternalLink aria-hidden /> {t("openForm")}</Link></Button>
          {data.owner && (
            <>
              <Button type="button" variant="outline" className="min-h-11" onClick={() => onEdit(form)}><Pencil aria-hidden /> {t("edit")}</Button>
              <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void apply({ action: "set_active", active: !form.is_active }, t(form.is_active ? "formClosed" : "formOpened"))}>
                {form.is_active ? <Lock aria-hidden /> : <LockOpen aria-hidden />} {t(form.is_active ? "closeForm" : "openAgain")}
              </Button>
              <Button type="button" variant="ghost" className="min-h-11 text-danger" onClick={() => setDeleting(true)}><Trash2 aria-hidden /> {t("delete")}</Button>
            </>
          )}
        </div>
        {data.owner && (
          <details className="rounded-xl border border-border">
            <summary className="flex min-h-11 cursor-pointer items-center px-3 font-bold">{t("supervisorsN", { count: form.admin_collaborators?.length ?? 0 })}</summary>
            <div className="grid gap-3 p-3 pt-0">
              <p className="text-sm leading-relaxed text-muted-foreground">{t("supervisorsHint")}</p>
              <ul className="flex flex-wrap gap-2">
                {(form.admin_collaborators ?? []).map((a) => (
                  <li key={a} className="flex items-center rounded-full bg-muted ps-3 text-sm">
                    <bdi className="break-all">{a}</bdi>
                    <button type="button" className="grid size-10 place-items-center rounded-full hover:text-danger" disabled={busy} aria-label={t("removeSupervisor", { email: a })} onClick={() => void apply({ action: "remove_admin", email: a }, t("supervisorRemoved"))}><X aria-hidden className="size-4" /></button>
                  </li>
                ))}
              </ul>
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (email.trim()) void apply({ action: "add_admin", newAdminEmail: email }, t("adminAdded", { email })).then((ok) => ok && setEmail(""));
                }}
              >
                <Field label={t("servantSEMail")} className="flex-1 basis-56">{(c) => <Input {...c} type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
                <Button type="submit" variant="outline" className="min-h-11" disabled={busy || !email.trim()}><UserPlus aria-hidden /> {t("addSupervisor")}</Button>
              </form>
            </div>
          </details>
        )}
      </SurfaceCard>
      <FormResponses form={form} responses={data.responses} marks={data.marks} onChange={(responses) => setData({ ...data, responses })} onRefresh={() => void load()} />
      {deleting && (
        <ConfirmDialog
          title={t("deleteFormTitle")}
          confirm={t("delete")}
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            try {
              await formsAction({ action: "delete_form", formId: form.id });
              toast.success(t("formDeleted"));
              onDeleted();
            } catch (err) {
              fail(err);
            }
          }}
        >
          {t("deleteFormHint", { count: data.responses.length })}
        </ConfirmDialog>
      )}
    </div>
  );
}

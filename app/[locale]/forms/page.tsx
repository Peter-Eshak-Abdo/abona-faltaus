"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ClipboardList, Plus } from "lucide-react";
import FormEditor from "@/components/forms/FormEditor";
import FormPanel from "@/components/forms/FormPanel";
import Field from "@/components/shell/Field";
import PageHeader from "@/components/shell/PageHeader";
import PageHelp from "@/components/shell/PageHelp";
import { PageShell, SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import SignInCard from "@/components/shell/SignInCard";
import { EmptyState, ErrorState } from "@/components/shell/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useRouter } from "@/i18n/navigation";
import { dateLocale } from "@/lib/date-locale";
import { myForms } from "@/lib/forms-client";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";
import type { ChurchForm } from "@/types/forms";

const FORM_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export default function ChurchFormsPage() {
  const t = useTranslations("Forms");
  const locale = useLocale();
  const user = useSession();
  const [forms, setForms] = useState<ChurchForm[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<ChurchForm | "new" | null>(null);
  const userId = user?.id;

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setForms((await myForms()).forms);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    if (userId) void Promise.resolve().then(load);
  }, [userId, load]);

  const current = forms?.find((f) => f.id === open);
  return (
    <>
      <PageHeader
        title={t("serviceFormsAndSurveys")}
        subtitle={t("intro")}
        width="xl"
        actions={user && !editing && (
          <Button type="button" onClick={() => setEditing("new")} aria-label={t("newForm")} className="size-11 rounded-full px-0 sm:w-auto sm:px-4"><Plus aria-hidden /> <span className="hidden sm:inline">{t("newForm")}</span></Button>
        )}
      />
      <PageShell width="xl" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <PageHelp id="forms" steps={["help1", "help2", "help3", "help4"].map((k) => t(k))} />
        {user === undefined ? (
          <Skeleton className="h-40 w-full rounded-2xl" />
        ) : user === null ? (
          <div className="grid items-start gap-4 md:grid-cols-2">
            <OpenByLink />
            <div className="grid gap-2">
              <SignInCard next="/forms">
                <SectionHeading icon={<ClipboardList />}>{t("forServants")}</SectionHeading>
                <p>{t("createFormsShareLinksReadThe")}</p>
              </SignInCard>
            </div>
          </div>
        ) : editing ? (
          <div className="mx-auto w-full max-w-3xl">
            <FormEditor
              form={editing === "new" ? undefined : editing}
              onCancel={() => setEditing(null)}
              onDone={(saved) => {
                setForms((list) => [saved, ...(list ?? []).filter((f) => f.id !== saved.id)]);
                setOpen(saved.id);
                setEditing(null);
              }}
            />
          </div>
        ) : failed ? (
          <ErrorState onRetry={() => void load()} />
        ) : !forms ? (
          <Skeleton className="h-64 w-full rounded-2xl" />
        ) : forms.length === 0 ? (
          <EmptyState icon={<ClipboardList />} title={t("youHaveNoFormsYet")} hint={t("createFormsShareLinksReadThe")} action={<Button type="button" className="min-h-11" onClick={() => setEditing("new")}>{t("createYourFirstForm")}</Button>} />
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
            <nav aria-labelledby="my-forms" className={cn(current && "max-lg:hidden")}>
              <h2 id="my-forms" className="mb-2 font-bold">{t("yourForms", { count: forms.length })}</h2>
              <ul className="grid gap-2">
                {forms.map((f) => (
                  <li key={f.id}>
                    <button type="button" aria-current={open === f.id ? "true" : undefined} onClick={() => setOpen(f.id)} className="min-h-16 w-full rounded-2xl border border-border bg-card p-3 text-start hover:border-primary aria-[current=true]:border-primary aria-[current=true]:bg-primary/10">
                      <span className="block break-words font-bold">{f.title}</span>
                      <span className="block text-sm text-muted-foreground">
                        {f.is_active ? t("open") : t("closed")} · {t("questionsN", { count: f.fields?.length ?? 0 })}
                        {f.created_at && ` · ${new Date(f.created_at).toLocaleDateString(dateLocale(locale), { day: "numeric", month: "short", year: "numeric" })}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
            {current ? (
              <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
                <Button type="button" variant="outline" className="min-h-11 justify-self-start lg:hidden print:hidden" onClick={() => setOpen(null)}>{t("allForms")}</Button>
                <FormPanel
                  key={current.id}
                  id={current.id}
                  onEdit={setEditing}
                  onChanged={(f) => setForms(forms.map((x) => (x.id === f.id ? f : x)))}
                  onDeleted={() => {
                    setForms(forms.filter((x) => x.id !== current.id));
                    setOpen(null);
                  }}
                />
              </div>
            ) : (
              <SurfaceCard className="text-center text-muted-foreground max-lg:hidden">{t("chooseAFormToSeeIts")}</SurfaceCard>
            )}
          </div>
        )}
      </PageShell>
    </>
  );
}

/** For whoever was sent a form: the link or its id opens it. */
function OpenByLink() {
  const t = useTranslations("Forms");
  const router = useRouter();
  const [link, setLink] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <SurfaceCard>
      <SectionHeading hint={t("haveLinkHint")}>{t("haveLink")}</SectionHeading>
      <form
        className="grid gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const id = FORM_ID.exec(link)?.[0];
          if (id) router.push(`/forms/${id.toLowerCase()}`);
          else setWrong(true);
        }}
      >
        <Field label={t("formLink")} error={wrong ? t("wrongLink") : undefined}>{(c) => <Input {...c} dir="ltr" inputMode="url" value={link} onChange={(e) => { setLink(e.target.value); setWrong(false); }} />}</Field>
        <Button type="submit" className="min-h-11 justify-self-start">{t("openForm")}</Button>
      </form>
    </SurfaceCard>
  );
}

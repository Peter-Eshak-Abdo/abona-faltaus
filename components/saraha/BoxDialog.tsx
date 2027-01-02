"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { sarahaAction, SarahaError } from "@/components/saraha/api";
import Field from "@/components/shell/Field";
import Modal from "@/components/shell/Modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { serverMessage } from "@/lib/error-message";
import { lookColours, packDescription, readDescription, SARAHA_LOOKS, suggestSlug, type SarahaLink } from "@/lib/saraha";
import { toast } from "@/lib/toast";

/** A new box, or the words and the look of one that exists (its address never changes: it has been shared). */
export default function BoxDialog({ link, onDone, onClose }: { link?: SarahaLink; onDone: (link: SarahaLink) => void; onClose: () => void }) {
  const t = useTranslations("Saraha");
  const [title, setTitle] = useState(link?.title ?? "");
  const [slug, setSlug] = useState(link?.slug ?? "");
  const [box, setBox] = useState(readDescription(link?.description));
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const own = { title: title.trim() || t("serviceQuestionsBox"), description: packDescription({ ...box, text: box.text || t("writeYourQuestionFreelyYourIdentity") }) };
    try {
      const { link: saved } = await sarahaAction<{ link: SarahaLink }>(link ? { action: "update_link", linkId: link.id, ...own } : { action: "create_link", slug: slug.trim() || suggestSlug(title), ...own });
      toast.success(t(link ? "boxSaved" : "yourLinkWasCreated"));
      onDone(saved);
    } catch (err) {
      toast.error(serverMessage(err instanceof SarahaError ? err.message : "", t("theLinkCouldNotBeCreated")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t(link ? "changeBox" : "createANewQuestionsLink")} onClose={onClose}>
      <form onSubmit={save} className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <Field label={t("boxTitle")}>{(c) => <Input {...c} dir="auto" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("eGSecondaryClassQuestions")} />}</Field>
        {!link && (
          <Field label={t("slug")} hint={t("slugHint")}>
            {(c) => <Input {...c} dir="ltr" maxLength={50} autoCapitalize="none" spellCheck={false} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))} placeholder="youth-questions" />}
          </Field>
        )}
        <Field label={t("messageToYourClassOptional")}>{(c) => <Textarea {...c} dir="auto" maxLength={900} value={box.text} onChange={(e) => setBox({ ...box, text: e.target.value })} placeholder={t("writeYourQuestionFreelyYourIdentity")} />}</Field>
        <Field label={t("messageShownAfterAQuestionIs")}>{(c) => <Input {...c} dir="auto" maxLength={300} value={box.thanks} onChange={(e) => setBox({ ...box, thanks: e.target.value })} placeholder={t("prayForOurServiceGodBless")} />}</Field>
        <fieldset>
          <legend className="mb-2 text-sm font-bold">{t("chooseThePageSLook")}</legend>
          <div className="flex flex-wrap gap-2">
            {SARAHA_LOOKS.map((l) => {
              const [ground, , ink, accent] = lookColours(l);
              return (
                <button key={l} type="button" aria-pressed={box.look === l} aria-label={t(`looks.${l}`)} title={t(`looks.${l}`)} onClick={() => setBox({ ...box, look: l })} className="grid size-14 place-items-center rounded-2xl border border-border aria-pressed:ring-2 aria-pressed:ring-ring aria-pressed:ring-offset-2 aria-pressed:ring-offset-popover" style={{ backgroundColor: ground, color: ink }}>
                  {box.look === l ? <Check aria-hidden className="size-6" /> : <span aria-hidden className="size-5 rounded-full" style={{ backgroundColor: accent }} />}
                </button>
              );
            })}
          </div>
        </fieldset>
        <Button type="submit" className="min-h-12" disabled={busy}>{busy ? t("creating") : t(link ? "save" : "createTheLink")}</Button>
      </form>
    </Modal>
  );
}

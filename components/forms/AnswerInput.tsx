"use client";

import { useTranslations } from "next-intl";
import { Star } from "lucide-react";
import Field from "@/components/shell/Field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { AnswerError } from "@/lib/church-forms";
import { cn } from "@/lib/utils";
import type { FormAnswer, FormField } from "@/types/forms";

const KEYBOARD = {
  text: { type: "text" },
  phone: { type: "tel", inputMode: "tel", autoComplete: "tel", dir: "ltr" },
  email: { type: "email", inputMode: "email", autoComplete: "email", dir: "ltr" },
  number: { type: "text", inputMode: "decimal" },
  date: { type: "date" },
} as const;

/** One question of a form, with the keyboard that fits it. */
export default function AnswerInput({ field, value, error, onChange }: { field: FormField; value: FormAnswer | undefined; error?: AnswerError; onChange: (value: FormAnswer) => void }) {
  const t = useTranslations("Forms");
  const wrong = error && t(`wrong.${error}`);

  if (field.type === "multiple_choice" || field.type === "checkboxes" || field.type === "rating") {
    const many = field.type === "checkboxes";
    const picked = Array.isArray(value) ? value : value === undefined ? [] : [String(value)];
    const options = field.type === "rating" ? ["1", "2", "3", "4", "5"] : (field.options ?? []);
    return (
      <fieldset className="min-w-0" aria-invalid={error ? true : undefined} aria-describedby={error ? `${field.id}-error` : undefined} data-question={field.id}>
        <legend className="mb-1 text-sm font-bold">
          {field.label}
          {field.required && <span className="text-danger"> *<span className="sr-only"> {t("requiredMark")}</span></span>}
        </legend>
        <div className={field.type === "rating" ? "flex gap-1" : "grid gap-1"}>
          {options.map((o) => {
            const on = picked.includes(o);
            const change = () => onChange(field.type === "rating" ? Number(o) : many ? (on ? picked.filter((p) => p !== o) : [...picked, o]) : o);
            return field.type === "rating" ? (
              <label key={o} className="grid size-11 cursor-pointer place-items-center rounded-xl hover:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring">
                <input type="radio" name={field.id} checked={on} onChange={change} aria-label={t("starsN", { n: Number(o) })} className="sr-only" />
                <Star aria-hidden className={cn("size-7", Number(o) <= Number(picked[0] ?? 0) ? "fill-primary text-primary" : "text-muted-foreground")} />
              </label>
            ) : (
              <label key={o} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-muted">
                <input type={many ? "checkbox" : "radio"} name={field.id} checked={on} onChange={change} className="size-5 shrink-0 accent-primary" />
                <span className="min-w-0 break-words">{o}</span>
              </label>
            );
          })}
        </div>
        {wrong && <p id={`${field.id}-error`} role="alert" className="text-sm font-bold text-danger">{wrong}</p>}
      </fieldset>
    );
  }
  const text = value === undefined ? "" : String(value);
  return (
    <div data-question={field.id}>
      <Field label={field.label} required={field.required} error={wrong} hint={field.type === "phone" ? t("phoneHint") : undefined}>
        {(control) =>
          field.type === "paragraph" ? (
            <Textarea {...control} dir="auto" className="min-h-28" maxLength={5000} value={text} onChange={(e) => onChange(e.target.value)} />
          ) : (
            <Input {...control} dir="auto" {...KEYBOARD[field.type as keyof typeof KEYBOARD]} className="text-start text-base" maxLength={300} value={text} onChange={(e) => onChange(e.target.value)} />
          )
        }
      </Field>
    </div>
  );
}

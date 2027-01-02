// lib/church-forms.ts — the questions of a church form and the check of an answer. The page and the route use the same
// check: the page to show the mistake beside the question, the route because a page can be walked around.
import { egyptianPhone, westernDigits } from "@/lib/phone";
import { isPlausibleEmail, stripTags } from "@/lib/strip-tags";
import type { FormAnswer, FormField, FormFieldType } from "@/types/forms";

export const FIELD_TYPES = ["text", "paragraph", "phone", "email", "number", "date", "multiple_choice", "checkboxes", "rating"] as const satisfies readonly FormFieldType[];
export const WITH_OPTIONS: readonly FormFieldType[] = ["multiple_choice", "checkboxes"];
export const RESPONSE_STATUSES = ["new", "seen", "accepted", "waiting", "declined"] as const;
export type ResponseStatus = (typeof RESPONSE_STATUSES)[number];
export const MAX_FIELDS = 60;
const MAX_TEXT = { text: 300, paragraph: 5000 };

export type AnswerError = "required" | "phone" | "email" | "number" | "date" | "option" | "rating" | "long";

/** The questions as they are stored. Null: something is missing. */
export function cleanFields(input: unknown): FormField[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_FIELDS) return null;
  const out: FormField[] = [];
  const ids = new Set<string>();
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const f = raw as Record<string, unknown>;
    const id = typeof f.id === "string" ? f.id.slice(0, 64) : "";
    const label = typeof f.label === "string" ? stripTags(f.label).trim().slice(0, 300) : "";
    const type: FormFieldType = FIELD_TYPES.find((t) => t === f.type) ?? "text";
    if (!id || !label || ids.has(id)) return null;
    ids.add(id);
    const options = Array.isArray(f.options)
      ? [...new Set(f.options.filter((o): o is string => typeof o === "string").map((o) => stripTags(o).trim().slice(0, 200)).filter(Boolean))].slice(0, 50)
      : [];
    if (WITH_OPTIONS.includes(type) && options.length === 0) return null;
    out.push({ id, label, type, required: f.required === true, ...(WITH_OPTIONS.includes(type) && { options }) });
  }
  return out;
}

const empty = (v: unknown) => v === undefined || v === null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === "");
const realDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s;

/** The answer as it is stored, or why it is refused. An empty answer to an optional question is null. */
export function checkAnswer(field: FormField, input: unknown): { value: FormAnswer | null; error?: undefined } | { value?: undefined; error: AnswerError } {
  if (empty(input)) return field.required ? { error: "required" } : { value: null };
  if (field.type === "checkboxes") {
    const picked = (Array.isArray(input) ? input : [input]).filter((o): o is string => typeof o === "string" && !!field.options?.includes(o));
    return picked.length ? { value: [...new Set(picked)] } : { error: "option" };
  }
  if (typeof input !== "string" && typeof input !== "number") return { error: "required" };
  const text = stripTags(String(input)).trim();
  switch (field.type) {
    case "rating": {
      const n = Number(text);
      return Number.isInteger(n) && n >= 1 && n <= 5 ? { value: n } : { error: "rating" };
    }
    case "multiple_choice":
      return !field.options?.length || field.options.includes(text) ? { value: text } : { error: "option" };
    case "phone": {
      const phone = egyptianPhone(text);
      return phone ? { value: phone } : { error: "phone" };
    }
    case "email":
      return isPlausibleEmail(text) ? { value: text.toLowerCase() } : { error: "email" };
    case "number": {
      const n = Number(westernDigits(text).replace(/٫/g, "."));
      return Number.isFinite(n) && Math.abs(n) < 1e12 ? { value: n } : { error: "number" };
    }
    case "date":
      try {
        return realDate(westernDigits(text)) ? { value: westernDigits(text) } : { error: "date" };
      } catch {
        return { error: "date" };
      }
    default:
      if (text === "") return field.required ? { error: "required" } : { value: null };
      return [...text].length > MAX_TEXT[field.type === "paragraph" ? "paragraph" : "text"] ? { error: "long" } : { value: text };
  }
}

/** All answers of a form: what is stored, and the mistakes by question. Keys the form does not have are dropped. */
export function checkAnswers(fields: readonly FormField[], input: Record<string, unknown>): { answers: Record<string, FormAnswer>; errors: Record<string, AnswerError> } {
  const answers: Record<string, FormAnswer> = {};
  const errors: Record<string, AnswerError> = {};
  for (const f of fields) {
    const { value, error } = checkAnswer(f, Object.hasOwn(input, f.id) ? input[f.id] : undefined);
    if (error) errors[f.id] = error;
    else if (value !== null) answers[f.id] = value;
  }
  return { answers, errors };
}

export const answerText = (a: FormAnswer | undefined): string => (a === undefined ? "" : Array.isArray(a) ? a.join("، ") : String(a));
/** What the sender can quote to the servant: the start of the answer's own id. */
export const receiptNumber = (id: string): string => id.replace(/-/g, "").slice(0, 8).toUpperCase();

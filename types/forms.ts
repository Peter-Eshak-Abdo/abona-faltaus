// Church forms (questionnaires): `church_forms` + `church_form_responses` rows as used by the app.

export type FormFieldType = "text" | "paragraph" | "phone" | "email" | "number" | "date" | "multiple_choice" | "checkboxes" | "rating";

export interface FormField {
  id: string;
  label: string;
  type: FormFieldType;
  options?: string[];
  required: boolean;
}

/** One answer: text, a chosen option or a date (string), a number or a 1–5 rating, several options (list). */
export type FormAnswer = string | number | string[];

export interface ChurchForm {
  id: string;
  user_id: string;
  title: string;
  description?: string | null;
  fields: FormField[];
  is_active: boolean;
  admin_collaborators?: string[];
  created_at?: string;
}

export interface ChurchFormResponse {
  id: string;
  form_id: string;
  responses: Record<string, FormAnswer>;
  submitted_at: string;
  /** Missing until the migration 20270102000000 is applied. */
  status?: "new" | "seen" | "accepted" | "waiting" | "declined";
  note?: string | null;
}

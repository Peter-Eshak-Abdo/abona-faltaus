// Church forms (questionnaires): `church_forms` + `church_form_responses` rows as used by the app.

export type FormFieldType = "text" | "paragraph" | "multiple_choice" | "rating";

export interface FormField {
  id: string;
  label: string;
  type: FormFieldType;
  options?: string[];
  required: boolean;
}

/** One answer: text / chosen option (string) or a 1–5 rating (number). */
export type FormAnswer = string | number;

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
}

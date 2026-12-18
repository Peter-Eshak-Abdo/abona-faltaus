import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { quotePostgrestValue } from "@/lib/arabic-search";
import { guardRateLimit, guardKeyRateLimit, guardBodySize, guardSameOrigin, UUID_RE } from "@/lib/api-guard";
import type { ChurchForm, ChurchFormResponse, FormAnswer, FormField, FormFieldType } from "@/types/forms";
import { idempotencyKey } from "@/lib/idempotency";
import { isPlausibleEmail, stripTags } from "@/lib/strip-tags";

export const runtime = "nodejs";

// Every query here runs as the signed-in user (cookie session) under RLS: identity comes from
// the verified session only, never from query/body params, and no service-role key is needed.
// (The previous version trusted `?userId=&userEmail=` and threw a 500 whenever the service-role
// client was unavailable.)

const FORM_COLUMNS = "id, user_id, title, description, fields, is_active, admin_collaborators, created_at";
const PUBLIC_FORM_COLUMNS = "id, title, description, fields, is_active, created_at";
const MAX_FORMS_LISTED = 200;
const MAX_RESPONSES_LISTED = 2000;
const MAX_FIELDS = 60;
const MAX_FORMS_PER_DAY = 15;
const MAX_FORMS_TOTAL = 300;

type PublicForm = Pick<ChurchForm, "id" | "title" | "description" | "fields" | "is_active" | "created_at">;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });
const serverError = (where: string, err: unknown) => {
  console.error(`Forms ${where} error:`, err);
  return json({ error: "تعذر إتمام الطلب الآن، حاول مرة أخرى بعد قليل" }, 503);
};

/** Public form by id. Prefers the SECURITY DEFINER RPC (no table-wide read for anon); falls back
 *  to a narrow column select while the migration that creates the RPC has not been applied. */
async function loadPublicForm(
  supabase: Awaited<ReturnType<typeof createClient>>,
  formId: string,
): Promise<PublicForm | null> {
  const rpc = await supabase.rpc("get_public_church_form", { p_id: formId });
  if (!rpc.error) {
    const row = Array.isArray(rpc.data) ? rpc.data[0] : rpc.data;
    return (row as PublicForm | null) ?? null;
  }
  const { data } = await supabase.from("church_forms").select(PUBLIC_FORM_COLUMNS).eq("id", formId).maybeSingle();
  return (data as PublicForm | null) ?? null;
}

function sanitizeFields(input: unknown): FormField[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_FIELDS) return null;
  const allowedTypes = new Set<FormFieldType>(["text", "paragraph", "multiple_choice", "rating"]);
  const out: FormField[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const f = raw as Record<string, unknown>;
    const id = typeof f.id === "string" ? f.id.slice(0, 64) : "";
    const label = typeof f.label === "string" ? stripTags(f.label).trim().slice(0, 300) : "";
    const type: FormFieldType = allowedTypes.has(f.type as FormFieldType) ? (f.type as FormFieldType) : "text";
    if (!id || !label) return null;
    const options = Array.isArray(f.options)
      ? f.options.filter((o): o is string => typeof o === "string").slice(0, 50).map((o) => stripTags(o).slice(0, 200))
      : undefined;
    out.push({ id, label, type, required: f.required === true, ...(options ? { options } : {}) });
  }
  return out;
}

export async function GET(request: Request) {
  const limited = guardRateLimit(request, "forms-read", 60);
  if (limited) return limited;
  try {
    const { searchParams } = new URL(request.url);
    const formId = searchParams.get("id");
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // 1. A single form (public fields for everyone; responses for the owner/collaborators via RLS).
    if (formId) {
      if (!UUID_RE.test(formId)) return json({ error: "الاستبيان غير موجود" }, 404);

      if (user) {
        const { data: owned } = await supabase
          .from("church_forms")
          .select(FORM_COLUMNS)
          .eq("id", formId)
          .maybeSingle();
        const email = user.email?.toLowerCase().trim();
        const canManage =
          !!owned &&
          (owned.user_id === user.id ||
            (!!email && Array.isArray(owned.admin_collaborators) && owned.admin_collaborators.includes(email)));
        if (owned && canManage) {
          const { data: responses, error: respErr } = await supabase
            .from("church_form_responses")
            .select("id, form_id, responses, submitted_at")
            .eq("form_id", formId)
            .order("submitted_at", { ascending: false })
            .limit(MAX_RESPONSES_LISTED);
          if (respErr) return serverError("GET responses", respErr);
          return json({ success: true, form: owned, responses: (responses ?? []) as ChurchFormResponse[] });
        }
      }

      const form = await loadPublicForm(supabase, formId);
      if (!form) return json({ error: "الاستبيان غير موجود" }, 404);
      return json({ success: true, form: { ...form, admin_collaborators: [] }, responses: [] });
    }

    // 2. The signed-in servant's own forms (+ forms they collaborate on). Any `userId`/`userEmail`
    //    params from older clients are ignored: the session decides whose forms these are.
    if (searchParams.has("mine") || searchParams.has("userId") || searchParams.has("userEmail")) {
      if (!user) return json({ error: "يجب تسجيل الدخول أولاً" }, 401);
      const email = user.email?.toLowerCase().trim();
      let query = supabase.from("church_forms").select(FORM_COLUMNS);
      query = email
        ? query.or(`user_id.eq.${user.id},admin_collaborators.cs.{${quotePostgrestValue(email)}}`)
        : query.eq("user_id", user.id);
      const { data: forms, error } = await query
        .order("created_at", { ascending: false })
        .limit(MAX_FORMS_LISTED);
      if (error) return serverError("GET list", error);
      return json({ success: true, forms: forms ?? [] });
    }

    return json({ error: "معاملات غير صحيحة" }, 400);
  } catch (error) {
    return serverError("GET", error);
  }
}

export async function POST(request: Request) {
  const crossSite = guardSameOrigin(request);
  if (crossSite) return crossSite;
  const rateLimited = guardRateLimit(request, "forms", 30);
  if (rateLimited) return rateLimited;
  const tooLarge = guardBodySize(request, 262_144);
  if (tooLarge) return tooLarge;

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "طلب غير صالح" }, 400);
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "طلب غير صالح" }, 400);
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // أ. إنشاء استبيان جديد (يتطلب تسجيل دخول) — مع حد يومي وإجمالي لكل خادم
    if (body.action === "create_form") {
      if (!user) return json({ error: "يجب تسجيل الدخول لإنشاء استبيان" }, 401);
      const perUser = guardKeyRateLimit(`forms-create:${user.id}`, 5);
      if (perUser) return perUser;

      const title = typeof body.title === "string" ? stripTags(body.title).trim() : "";
      if (!title || title.length > 200) return json({ error: "يرجى تحديد عنوان الاستبيان" }, 400);
      const description = typeof body.description === "string" ? stripTags(body.description).trim().slice(0, 2000) : "";
      const fields = sanitizeFields(body.fields);
      if (!fields) return json({ error: "حقول الاستبيان غير صالحة" }, 400);
      const collaborators = Array.isArray(body.adminCollaborators)
        ? Array.from(
            new Set(
              body.adminCollaborators
                .filter((e): e is string => typeof e === "string" && isPlausibleEmail(e))
                .map((e) => e.trim().toLowerCase()),
            ),
          ).slice(0, 20)
        : [];

      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const [{ count: today }, { count: total }] = await Promise.all([
        supabase.from("church_forms").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", since),
        supabase.from("church_forms").select("id", { count: "exact", head: true }).eq("user_id", user.id),
      ]);
      if ((today ?? 0) >= MAX_FORMS_PER_DAY) {
        return json({ error: `وصلت للحد اليومي لإنشاء الاستبيانات (${MAX_FORMS_PER_DAY}). حاول غداً.` }, 429);
      }
      if ((total ?? 0) >= MAX_FORMS_TOTAL) {
        return json({ error: "وصلت للحد الأقصى لعدد الاستبيانات. احذف استبيانات قديمة أولاً." }, 429);
      }

      const { data, error } = await supabase
        .from("church_forms")
        .insert({ user_id: user.id, title, description, fields, admin_collaborators: collaborators, is_active: true })
        .select(FORM_COLUMNS)
        .single();
      if (error) {
        if (error.message?.includes("quota_")) return json({ error: "وصلت للحد المسموح لإنشاء الاستبيانات حالياً. حاول لاحقاً." }, 429);
        return serverError("create", error);
      }
      return json({ success: true, form: data });
    }

    // ب. تقديم إجابة استبيان من مخدوم (عام ومفتوح) — محدود لكل IP ولكل استبيان
    if (body.action === "submit_response") {
      const { formId, responses } = body;
      if (typeof formId !== "string" || !UUID_RE.test(formId) || !responses || typeof responses !== "object" || Array.isArray(responses)) {
        return json({ error: "بيانات الاستجابة غير مكتملة" }, 400);
      }
      const perForm = guardRateLimit(request, `forms-submit:${formId}`, 5, 10 * 60_000);
      if (perForm) return perForm;
      if (JSON.stringify(responses).length > 100_000 || Object.keys(responses).length > MAX_FIELDS) {
        return json({ error: "حجم الإجابة كبير جداً" }, 413);
      }
      const clean: Record<string, FormAnswer> = {};
      for (const [k, v] of Object.entries(responses as Record<string, unknown>)) {
        const key = k.slice(0, 64);
        if (typeof v === "string") clean[key] = stripTags(v).slice(0, 5000);
        else if (typeof v === "number" && Number.isFinite(v)) clean[key] = v;
      }

      const target = await loadPublicForm(supabase, formId);
      if (!target || target.is_active === false) return json({ error: "الاستبيان غير موجود أو مغلق" }, 404);

      const key = idempotencyKey(request);
      // No `.select()` back: visitors may insert but not read responses (RLS).
      const { error } = await supabase.from("church_form_responses").insert({ ...(key && { id: key }), form_id: formId, responses: clean });
      // The same answer again (sent from the offline queue after a lost reply): it is stored already.
      if (error?.code === "23505" && key) return json({ success: true });
      if (error) {
        if (error.message?.includes("rate_limited")) return json({ error: "ضغط كبير على هذا الاستبيان، حاول بعد دقيقة" }, 429);
        return serverError("submit", error);
      }
      return json({ success: true });
    }

    // ج. إضافة خادم مشرف (للمالك الفعلي فقط)
    if (body.action === "add_admin") {
      if (!user) return json({ error: "يجب تسجيل الدخول" }, 401);
      const { formId, newAdminEmail } = body;
      if (typeof formId !== "string" || !UUID_RE.test(formId) || typeof newAdminEmail !== "string" || !isPlausibleEmail(newAdminEmail)) {
        return json({ error: "بيانات الإضافة غير مكتملة" }, 400);
      }
      const { data: form } = await supabase
        .from("church_forms")
        .select("user_id, admin_collaborators")
        .eq("id", formId)
        .maybeSingle();
      if (!form) return json({ error: "الاستبيان غير موجود" }, 404);
      if (form.user_id !== user.id) return json({ error: "غير مصرح لك بإضافة مدراء لهذا الاستبيان" }, 403);

      const current: string[] = Array.isArray(form.admin_collaborators) ? form.admin_collaborators : [];
      if (current.length >= 20) return json({ error: "الحد الأقصى 20 مشرفاً" }, 400);
      const updatedAdmins = Array.from(new Set([...current, newAdminEmail.trim().toLowerCase()]));
      const { error } = await supabase
        .from("church_forms")
        .update({ admin_collaborators: updatedAdmins })
        .eq("id", formId)
        .eq("user_id", user.id);
      if (error) return serverError("add_admin", error);
      return json({ success: true, admins: updatedAdmins });
    }

    return json({ error: "Invalid action" }, 400);
  } catch (error) {
    return serverError("POST", error);
  }
}

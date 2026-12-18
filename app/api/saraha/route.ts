import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { guardRateLimit, guardKeyRateLimit, guardBodySize, guardSameOrigin, UUID_RE } from "@/lib/api-guard";
import { sanitizeInput } from "@/lib/security-validation";
import { idempotencyKey } from "@/lib/idempotency";
import { stripTags } from "@/lib/strip-tags";

export const runtime = "nodejs";

// All queries run as the caller (cookie session) under RLS. The inbox owner is ALWAYS the
// verified session user — a `?userId=` from older clients is ignored — and no service-role key
// is needed (its absence used to turn every inbox load into a 500).

const LINK_COLUMNS = "id, slug, title, description, is_active, created_at";
const MESSAGE_COLUMNS = "id, link_id, content, is_read, is_archived, reply_text, replied_at, created_at";
const MAX_MESSAGES_LISTED = 500;
const MAX_LINKS_PER_USER = 20;
const MAX_MESSAGE_CHARS = 2000;

type PublicLink = { id: string; slug: string; title: string; description: string | null; owner_id?: string };

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });
const serverError = (where: string, err: unknown) => {
  console.error(`Saraha ${where} error:`, err);
  return json({ error: "تعذر إتمام الطلب الآن، حاول مرة أخرى بعد قليل" }, 503);
};

type Db = Awaited<ReturnType<typeof createClient>>;

/** Active link by slug via the SECURITY DEFINER RPC (public columns only, no owner id). By id, or
 *  while that migration is not applied yet, falls back to a narrow select that includes the owner
 *  (pre-migration RLS still lets anyone read active links). */
async function findActiveLink(supabase: Db, by: { slug?: string; id?: string }): Promise<PublicLink | null> {
  const rpc = by.slug ? await supabase.rpc("get_public_saraha_link", { p_slug: by.slug }) : null;
  if (rpc && !rpc.error) {
    const row = Array.isArray(rpc.data) ? rpc.data[0] : rpc.data;
    return (row as PublicLink | null) ?? null;
  }
  let q = supabase.from("saraha_links").select("id, slug, title, description, user_id").eq("is_active", true);
  q = by.slug ? q.eq("slug", by.slug) : q.eq("id", by.id ?? "");
  const { data } = await q.maybeSingle();
  if (!data) return null;
  const { user_id, ...rest } = data as PublicLink & { user_id: string };
  return { ...rest, owner_id: user_id };
}

const SLUG_RE = /^[a-z0-9_-]{3,50}$/;

export async function GET(request: Request) {
  const limited = guardRateLimit(request, "saraha-read", 60);
  if (limited) return limited;
  try {
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get("slug");
    const linkId = searchParams.get("linkId");
    const supabase = await createClient();

    // 1. صفحة المخدوم: بيانات الرابط العامة فقط
    if (slug) {
      const clean = slug.trim().toLowerCase();
      if (!SLUG_RE.test(clean)) return json({ error: "الرابط غير موجود أو تم إيقافه" }, 404);
      const link = await findActiveLink(supabase, { slug: clean });
      if (!link) return json({ error: "الرابط غير موجود أو تم إيقافه" }, 404);
      return json({ success: true, link: { id: link.id, slug: link.slug, title: link.title, description: link.description, is_active: true } });
    }

    // 2. صندوق الخادم: الجلسة فقط تحدد صاحب الصندوق
    if (searchParams.has("mine") || searchParams.has("userId")) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return json({ error: "يجب تسجيل الدخول للوصول لصندوق الصراحة" }, 401);
      if (linkId && !UUID_RE.test(linkId)) return json({ error: "معرف الرابط غير صالح" }, 400);

      const { data: links, error: linkErr } = await supabase
        .from("saraha_links")
        .select(LINK_COLUMNS)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(MAX_LINKS_PER_USER * 2);
      if (linkErr) return serverError("GET links", linkErr);

      let msgQuery = supabase.from("saraha_messages").select(MESSAGE_COLUMNS).eq("servant_id", user.id);
      if (linkId) msgQuery = msgQuery.eq("link_id", linkId);
      const { data: messages, error: msgErr } = await msgQuery
        .order("created_at", { ascending: false })
        .limit(MAX_MESSAGES_LISTED);
      if (msgErr) return serverError("GET messages", msgErr);

      return json({ success: true, links: links ?? [], messages: messages ?? [] });
    }

    return json({ error: "Missing parameters" }, 400);
  } catch (error) {
    return serverError("GET", error);
  }
}

export async function POST(request: Request) {
  const crossSite = guardSameOrigin(request);
  if (crossSite) return crossSite;
  const rateLimited = guardRateLimit(request, "saraha", 20);
  if (rateLimited) return rateLimited;
  const tooLarge = guardBodySize(request, 16_384);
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

    // أ. إنشاء رابط جديد للخادم
    if (body.action === "create_link") {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return json({ error: "يجب تسجيل الدخول لإنشاء رابط" }, 401);
      const perUser = guardKeyRateLimit(`saraha-create:${user.id}`, 5, 10 * 60_000);
      if (perUser) return perUser;

      const cleanSlug = String(body.slug ?? "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 50);
      if (cleanSlug.length < 3) return json({ error: "الرابط يجب ألا يقل عن 3 أحرف إنجليزية/أرقام" }, 400);
      const title = typeof body.title === "string" && body.title.trim() ? stripTags(body.title).trim().slice(0, 120) : "صندوق أسئلة واستفسارات الخدمة";
      const description =
        typeof body.description === "string" && body.description.trim()
          ? stripTags(body.description).trim().slice(0, 1500)
          : "اكتب سؤالك بكل صراحة وبدون ظهور هويتك.";

      const { count } = await supabase.from("saraha_links").select("id", { count: "exact", head: true }).eq("user_id", user.id);
      if ((count ?? 0) >= MAX_LINKS_PER_USER) {
        return json({ error: `الحد الأقصى ${MAX_LINKS_PER_USER} رابطاً لكل خادم` }, 429);
      }

      const { data, error } = await supabase
        .from("saraha_links")
        .insert({ user_id: user.id, slug: cleanSlug, title, description, is_active: true })
        .select(LINK_COLUMNS)
        .single();
      if (error) {
        if (error.code === "23505") return json({ error: "هذا الرابط مستخدم بالفعل، اختر اسماً آخر" }, 400);
        if (error.message?.includes("quota_")) return json({ error: `الحد الأقصى ${MAX_LINKS_PER_USER} رابطاً لكل خادم` }, 429);
        return serverError("create_link", error);
      }
      return json({ success: true, link: data });
    }

    // ب. رسالة مجهولة من المخدوم — محدودة لكل IP ولكل رابط، مع فخ للبوتات
    if (body.action === "send_message") {
      const { linkId, content, website } = body;
      // Honeypot: a hidden field real users never fill. Pretend success so bots learn nothing.
      if (typeof website === "string" && website.trim() !== "") return json({ success: true, message: "تم إرسال سؤالك للخادم بنجاح وبسرية تامة." });
      const text = typeof content === "string" ? content.trim() : "";
      if (typeof linkId !== "string" || !UUID_RE.test(linkId) || !text) {
        return json({ error: "يرجى كتابة نص السؤال أو الاستفسار" }, 400);
      }
      if (text.length > MAX_MESSAGE_CHARS) return json({ error: `النص طويل جداً (الحد الأقصى ${MAX_MESSAGE_CHARS} حرف)` }, 400);
      if (text.length < 2 || /(.)\1{30,}/u.test(text) || (text.match(/https?:\/\//gi)?.length ?? 0) > 2) {
        return json({ error: "لا يمكن إرسال هذه الرسالة" }, 400);
      }
      const perIpPerLink = guardRateLimit(request, `saraha-send:${linkId}`, 5, 10 * 60_000);
      if (perIpPerLink) return perIpPerLink;
      const perLink = guardKeyRateLimit(`saraha-inbox:${linkId}`, 60, 10 * 60_000);
      if (perLink) return perLink;

      // The recipient is derived inside the database (SECURITY DEFINER RPC), never from the client,
      // and the RPC also enforces a per-link flood limit. No IP / user agent is stored.
      const safeContent = sanitizeInput(text);
      // The key makes a message from the offline queue, sent again after a lost reply, the same message.
      const key = idempotencyKey(request);
      const params = { p_link_id: linkId, p_content: safeContent };
      let rpc = await supabase.rpc("send_saraha_message", key ? { ...params, p_id: key } : params);
      // PGRST202: the function without `p_id` (migration 20261218030000 is not applied yet).
      if (key && rpc.error?.code === "PGRST202") rpc = await supabase.rpc("send_saraha_message", params);
      if (!rpc.error) {
        if (rpc.data === false) return json({ error: "الرابط غير موجود أو تم إيقافه" }, 404);
        return json({ success: true, message: "تم إرسال سؤالك للخادم بنجاح وبسرية تامة." });
      }
      if (rpc.error.message?.includes("rate_limited")) {
        return json({ error: "تم إرسال رسائل كثيرة لهذا الصندوق، حاول بعد قليل" }, 429);
      }
      if (rpc.error.code !== "PGRST202") return serverError("send_message", rpc.error);

      // Pre-migration fallback: resolve the owner from the active link, then insert.
      const link = await findActiveLink(supabase, { id: linkId });
      if (!link?.owner_id) return json({ error: "الرابط غير موجود أو تم إيقافه" }, 404);
      const { error } = await supabase.from("saraha_messages").insert({
        link_id: link.id,
        servant_id: link.owner_id,
        content: safeContent,
        is_read: false,
      });
      if (error) return serverError("send_message", error);
      return json({ success: true, message: "تم إرسال سؤالك للخادم بنجاح وبسرية تامة." });
    }

    // ج. حذف رسالة (الخادم المستلم فقط — RLS + فلتر صريح)
    if (body.action === "delete_message") {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return json({ error: "يجب تسجيل الدخول" }, 401);
      const { messageId } = body;
      if (typeof messageId !== "string" || !UUID_RE.test(messageId)) return json({ error: "معرف الرسالة غير صالح" }, 400);
      const { error } = await supabase.from("saraha_messages").delete().eq("id", messageId).eq("servant_id", user.id);
      if (error) return serverError("delete_message", error);
      return json({ success: true });
    }

    return json({ error: "Invalid action" }, 400);
  } catch (error) {
    return serverError("POST", error);
  }
}

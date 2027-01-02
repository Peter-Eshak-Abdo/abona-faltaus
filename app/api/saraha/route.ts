import { createClient } from "@/lib/supabase/server";
import { guardRateLimit, guardKeyRateLimit, guardBodySize, guardSameOrigin, UUID_RE } from "@/lib/api-guard";
import { sanitizeInput } from "@/lib/security-validation";
import { idempotencyKey } from "@/lib/idempotency";
import { stripTags } from "@/lib/strip-tags";
import { after, NextResponse } from "next/server";
import { moderate } from "@/lib/community/moderation";
import { sendOwnerMail } from "@/lib/mailer";

export const runtime = "nodejs";

// All queries run as the caller (cookie session) under RLS. The inbox owner is ALWAYS the
// verified session user — a `?userId=` from older clients is ignored — and no service-role key
// is needed (its absence used to turn every inbox load into a 500).

const LINK_COLUMNS = "id, slug, title, description, is_active, created_at";
const MESSAGE_COLUMNS = "id, link_id, content, is_read, is_archived, reply_text, replied_at, created_at";
const MAX_MESSAGES_LISTED = 500;
const MAX_LINKS_PER_USER = 20;
const MAX_MESSAGE_CHARS = 2000;
// Columns and functions of the migration 20270102000000; without them the box works as before it.
const NEW_MESSAGE_COLUMNS = ", is_public, sender_name";
const noSuchColumn = (error: { code?: string } | null) => error?.code === "42703" || error?.code === "PGRST204";
const noSuchFunction = (error: { code?: string } | null) => error?.code === "PGRST202";
const notReady = () => json({ error: "الخاصية دي لسه بتتجهز", code: "not_ready" }, 503);

/** Marks the messages of one device in one box, so that the owner can block it. Tells nothing about the person, and differs
 *  from box to box. */
async function senderKey(device: unknown, linkId: string): Promise<string | null> {
  if (typeof device !== "string" || !UUID_RE.test(device)) return null;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${device.toLowerCase()}:${linkId.toLowerCase()}`));
  return Buffer.from(digest).toString("hex").slice(0, 40);
}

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
      const shown = await supabase.rpc("get_public_saraha_answers", { p_slug: clean });
      return json({
        success: true,
        link: { id: link.id, slug: link.slug, title: link.title, description: link.description, is_active: true },
        answers: shown.error ? [] : (shown.data ?? []),
      });
    }

    // The sender's own device asks for the answers to the messages it sent, by their random ids.
    const sent = searchParams.get("replies");
    if (sent !== null) {
      const ids = sent.split(",").filter((id) => UUID_RE.test(id)).slice(0, 30);
      const { data, error } = ids.length ? await supabase.rpc("get_saraha_replies", { p_ids: ids }) : { data: [], error: null };
      if (error && !noSuchFunction(error)) return serverError("GET replies", error);
      return json({ success: true, replies: data ?? [] });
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

      const list = (columns: string) => {
        const query = supabase.from("saraha_messages").select(columns).eq("servant_id", user.id);
        return (linkId ? query.eq("link_id", linkId) : query).order("created_at", { ascending: false }).limit(MAX_MESSAGES_LISTED);
      };
      let found = await list(MESSAGE_COLUMNS + NEW_MESSAGE_COLUMNS);
      const extras = !noSuchColumn(found.error);
      if (!extras) found = await list(MESSAGE_COLUMNS);
      if (found.error) return serverError("GET messages", found.error);

      return json({ success: true, links: links ?? [], messages: found.data ?? [], extras });
    }

    return json({ error: "Missing parameters" }, 400);
  } catch (error) {
    return serverError("GET", error);
  }
}

export async function POST(request: Request) {
  const crossSite = guardSameOrigin(request);
  if (crossSite) return crossSite;
  const rateLimited = guardRateLimit(request, "saraha", 40);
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
      // Several young people share the address of one home or church.
      const perIpPerLink = guardRateLimit(request, `saraha-send:${linkId}`, 15, 10 * 60_000);
      if (perIpPerLink) return perIpPerLink;
      const perLink = guardKeyRateLimit(`saraha-inbox:${linkId}`, 60, 10 * 60_000);
      if (perLink) return perLink;

      // An insult or a threat is refused, and the sender told why. A cry for help always arrives, and is answered with a number.
      const name = typeof body.name === "string" ? stripTags(body.name).replace(/\s+/g, " ").trim().slice(0, 60) : "";
      const verdict = moderate(name, text);
      if (verdict.decision === "block" || verdict.flags.some((f) => f === "insult" || f === "threat")) return json({ error: "الرسالة فيها كلام مخالف", code: "blocked", flags: verdict.flags }, 422);

      // The recipient is derived inside the database (SECURITY DEFINER RPC), never from the client,
      // and the RPC also enforces a per-link flood limit. No IP / user agent is stored.
      const safeContent = sanitizeInput(text);
      // The id makes a message from the offline queue, sent again after a lost reply, the same message; the sender's device
      // keeps it and asks with it for the answer.
      const id = idempotencyKey(request) ?? crypto.randomUUID();
      const sent = { success: true, id, crisis: verdict.flags.includes("crisis"), message: "تم إرسال سؤالك للخادم بنجاح وبسرية تامة." };
      const params = { p_link_id: linkId, p_content: safeContent };
      let rpc = await supabase.rpc("send_saraha_message", { ...params, p_id: id, p_name: name || null, p_sender: await senderKey(body.device, linkId) });
      // The function of before the migration 20270102000000, then the one of before 20261218030000.
      if (noSuchFunction(rpc.error)) rpc = await supabase.rpc("send_saraha_message", { ...params, p_content: name ? `${safeContent}\n\n— ${name}` : safeContent, p_id: id });
      if (noSuchFunction(rpc.error)) rpc = await supabase.rpc("send_saraha_message", params);
      if (!rpc.error) return rpc.data === false ? json({ error: "الرابط غير موجود أو تم إيقافه" }, 404) : json(sent);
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
      return json(sent);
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

    // د. باقي أعمال صاحب الصندوق
    if (typeof body.action === "string" && ["update_message", "block_sender", "unblock_all", "report_message", "update_link", "delete_link"].includes(body.action)) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return json({ error: "يجب تسجيل الدخول" }, 401);

      if (body.action === "unblock_all") {
        const { error } = await supabase.rpc("unblock_saraha_senders");
        return noSuchFunction(error) ? notReady() : error ? serverError("unblock_all", error) : json({ success: true });
      }

      if (body.action === "update_link" || body.action === "delete_link") {
        const { linkId } = body;
        if (typeof linkId !== "string" || !UUID_RE.test(linkId)) return json({ error: "معرف الرابط غير صالح" }, 400);
        const table = supabase.from("saraha_links");
        if (body.action === "delete_link") {
          const { data, error } = await table.delete().eq("id", linkId).eq("user_id", user.id).select("id").maybeSingle();
          return error ? serverError("delete_link", error) : data ? json({ success: true }) : json({ error: "الرابط غير موجود" }, 404);
        }
        const title = typeof body.title === "string" ? stripTags(body.title).trim().slice(0, 120) : "";
        const change = {
          ...(typeof body.active === "boolean" && { is_active: body.active }),
          ...(title && { title }),
          ...(typeof body.description === "string" && body.description.trim() && { description: stripTags(body.description).trim().slice(0, 1500) }),
        };
        if (!Object.keys(change).length) return json({ error: "طلب غير صالح" }, 400);
        const { data, error } = await table.update(change).eq("id", linkId).eq("user_id", user.id).select(LINK_COLUMNS).maybeSingle();
        return error ? serverError("update_link", error) : data ? json({ success: true, link: data }) : json({ error: "الرابط غير موجود" }, 404);
      }

      const { messageId } = body;
      if (typeof messageId !== "string" || !UUID_RE.test(messageId)) return json({ error: "معرف الرسالة غير صالح" }, 400);

      if (body.action === "block_sender") {
        const { data, error } = await supabase.rpc("block_saraha_sender", { p_message: messageId });
        if (noSuchFunction(error)) return notReady();
        if (error) return serverError("block_sender", error);
        return data ? json({ success: true }) : json({ error: "الرسالة دي قديمة ومش ممكن حظر اللي بعتها", code: "no_sender" }, 409);
      }

      if (body.action === "report_message") {
        const { data, error } = await supabase.from("saraha_messages").select("content, created_at").eq("id", messageId).eq("servant_id", user.id).maybeSingle();
        if (error) return serverError("report_message", error);
        if (!data) return json({ error: "الرسالة غير موجودة" }, 404);
        after(() => sendOwnerMail({ subject: "بلاغ عن رسالة في صندوق الصراحة", rows: [["الرسالة", data.content], ["وقت الإرسال", data.created_at], ["رقم الرسالة", messageId]], idempotencyKey: `saraha-report-${messageId}` }));
        const archived = await supabase.from("saraha_messages").update({ is_archived: true, is_read: true }).eq("id", messageId).eq("servant_id", user.id);
        return archived.error ? serverError("report_message", archived.error) : json({ success: true });
      }

      // A reply is private unless the owner shows it.
      const reply = typeof body.reply === "string" ? stripTags(body.reply).trim().slice(0, 2000) : undefined;
      if (reply && moderate(reply).decision === "block") return json({ error: "الرد فيه كلام مخالف", code: "blocked" }, 422);
      const change = {
        ...(typeof body.read === "boolean" && { is_read: body.read }),
        ...(typeof body.archived === "boolean" && { is_archived: body.archived }),
        ...(reply !== undefined && { reply_text: reply || null, replied_at: reply ? new Date().toISOString() : null, is_read: true }),
        ...(typeof body.public === "boolean" && { is_public: body.public }),
      };
      if (!Object.keys(change).length) return json({ error: "طلب غير صالح" }, 400);
      const { data, error } = await supabase.from("saraha_messages").update(change).eq("id", messageId).eq("servant_id", user.id).select("id").maybeSingle();
      if (noSuchColumn(error)) return notReady();
      if (error) return serverError("update_message", error);
      return data ? json({ success: true }) : json({ error: "الرسالة غير موجودة" }, 404);
    }

    return json({ error: "Invalid action" }, 400);
  } catch (error) {
    return serverError("POST", error);
  }
}

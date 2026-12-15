// lib/route-metadata.ts — one source of truth for per-route <title>, description, canonical URL,
// OpenGraph and robots. Most pages are client components (they cannot export `metadata`), so each
// route gets a tiny server layout (`app/[locale]/<route>/layout.tsx`) that calls routeMetadata().
import type { Metadata } from "next";

type Copy = { title: string; description: string };
type Entry = {
  ar: Copy;
  en?: Copy;
  /** Private / per-user / runtime pages: keep them out of search results. */
  noindex?: boolean;
  /** The page itself renders no <h1> in at least one state: the layout adds a visually hidden one. */
  srH1?: boolean;
};

const SITE_AR = "أبونا فلتاؤس";
const SITE_EN = "Abouna Faltaous";

export const ROUTE_METADATA = {
  "/3zat": {
    ar: { title: "العظات والتأملات الروحية", description: "عظات وتأملات صوتية ومرئية لآباء الكنيسة القبطية الأرثوذكسية." },
    en: { title: "Sermons & Meditations", description: "Audio and video sermons from Coptic Orthodox fathers." },
  },
  "/about": {
    ar: { title: "عن أبونا فلتاؤس السرياني", description: "سيرة القمص فلتاؤس السرياني وفكرة الموقع ورسالته." },
    en: { title: "About Abouna Faltaous", description: "The life of Fr. Faltaous El-Souriany and the mission of this site." },
  },
  "/admin": {
    ar: { title: "لوحة التحكم", description: "إدارة الإشعارات والآيات اليومية." },
    noindex: true,
    srH1: true,
  },
  "/admin/reviews": {
    ar: { title: "إدارة التقييمات", description: "مراجعة تقييمات الزوار والرد عليها." },
    noindex: true,
  },
  "/agpeya": {
    ar: { title: "الأجبية — صلوات السواعي", description: "صلوات الأجبية القبطية لكل ساعات اليوم مع المزامير والقطع والتحاليل." },
    en: { title: "The Agpeya — Book of Hours", description: "The Coptic Agpeya prayers for every hour of the day." },
  },
  "/al7an": {
    ar: { title: "الألحان القبطية", description: "مكتبة الألحان القبطية بالصوت والنص مع إمكانية الاستماع بدون إنترنت." },
    en: { title: "Coptic Hymns", description: "A library of Coptic hymns with audio and text, available offline." },
    srH1: true,
  },
  "/auth/forgot-password": {
    ar: { title: "نسيت كلمة المرور", description: "استعادة الدخول إلى حسابك." },
    noindex: true,
  },
  "/auth/login": {
    ar: { title: "تسجيل الدخول", description: "سجّل الدخول إلى حسابك في موقع أبونا فلتاؤس." },
    en: { title: "Sign in", description: "Sign in to your Abouna Faltaous account." },
    noindex: true,
    srH1: true,
  },
  "/auth/profile": {
    ar: { title: "الملف الشخصي", description: "بيانات حسابك وإعداداته." },
    noindex: true,
  },
  "/auth/reset-password": {
    ar: { title: "تعيين كلمة مرور جديدة", description: "اختر كلمة مرور جديدة لحسابك." },
    noindex: true,
  },
  "/auth/signin": {
    ar: { title: "الدخول إلى الحساب", description: "الدخول إلى حسابك في موقع أبونا فلتاؤس." },
    noindex: true,
  },
  "/auth/signup": {
    ar: { title: "إنشاء حساب جديد", description: "أنشئ حساباً لحفظ المفضلة والمسابقات والملاحظات." },
    en: { title: "Create an account", description: "Create an account to save favourites, quizzes and notes." },
    noindex: true,
  },
  "/bible": {
    ar: { title: "الكتاب المقدس — قراءة وبحث", description: "اقرأ الكتاب المقدس بالعربية (مع الأسفار القانونية الثانية) والقبطية، وابحث في كل الآيات." },
    en: { title: "The Holy Bible — Read & Search", description: "Read the Holy Bible in Arabic (with the deuterocanon) and Coptic, and search every verse." },
    srH1: true,
  },
  "/bible/day": {
    ar: { title: "فقرات الاجتماع", description: "أنشئ فقرات آيات لاجتماعك وشاركها بكود." },
    en: { title: "Meeting passages", description: "Build verse passages for your meeting and share them with a code." },
  },
  "/bible/day/[code]": {
    ar: { title: "آيات الاجتماع", description: "فقرات الآيات المختارة لهذا الاجتماع." },
    noindex: true,
    srH1: true,
  },
  "/bible/favorites": {
    ar: { title: "الآيات المفضلة", description: "الآيات التي حفظتها في المفضلة." },
    noindex: true,
  },
  "/calendar": {
    ar: { title: "التقويم القبطي", description: "التقويم القبطي والأعياد والأصوام والمناسبات الكنسية." },
    en: { title: "Coptic Calendar", description: "The Coptic calendar with feasts, fasts and church occasions." },
  },
  "/daily-verse": {
    ar: { title: "آية اليوم", description: "آية من الكتاب المقدس لكل يوم بتوقيت القاهرة، للاستماع والمشاركة والحفظ، وتعمل بدون إنترنت." },
    en: { title: "Verse of the Day", description: "A Bible verse for every day (Cairo time) to read, hear, share and save, also offline." },
  },
  "/chat": {
    ar: { title: "المساعد الأرثوذكسي الذكي", description: "اسأل عن الكتاب المقدس والعقيدة والطقس والتاريخ الكنسي." },
    en: { title: "Orthodox AI Assistant", description: "Ask about Scripture, dogma, rites and church history." },
    srH1: true,
  },
  "/class-coordinator": {
    ar: { title: "منسق فصول مدارس الأحد", description: "تنظيم فصول وخدام مدارس الأحد." },
    noindex: true,
  },
  "/exam/exam-settings": {
    ar: { title: "إعدادات امتحان المجموعات", description: "اختر الفئات وعدد المجموعات والأسئلة لامتحان المجموعات." },
    srH1: true,
  },
  "/exam/exam-settings/exam-groups": {
    ar: { title: "امتحان المجموعات", description: "مسابقة بين المجموعات على أسئلة كنسية." },
    noindex: true,
    srH1: true,
  },
  "/exam/individual-questions": {
    ar: { title: "الأسئلة الفردية — مستويات الشماس", description: "اختبر معلوماتك الكنسية وارتقِ في المستويات من مبتدئ إلى شماس كامل." },
    en: { title: "Solo questions — Deacon levels", description: "Test your church knowledge and level up." },
  },
  "/exam/individual-questions/exam-individual": {
    ar: { title: "ميدان الأسئلة الفردية", description: "أجب عن الأسئلة واجمع النقاط." },
    noindex: true,
    srH1: true,
  },
  "/exam/quiz/dashboard": {
    ar: { title: "لوحة المسابقات", description: "أنشئ مسابقاتك وأدرها وشاركها بالكود." },
    noindex: true,
  },
  "/exam/quiz/quiz/[quizId]/host": {
    ar: { title: "إدارة المسابقة", description: "شاشة المسؤول لإدارة المسابقة المباشرة." },
    noindex: true,
  },
  "/exam/quiz/quiz/[quizId]/join": {
    ar: { title: "الانضمام إلى المسابقة", description: "اختر اسم فريقك وانضم إلى المسابقة." },
    noindex: true,
    srH1: true,
  },
  "/exam/quiz/quiz/[quizId]/play": {
    ar: { title: "المسابقة المباشرة", description: "أجب عن أسئلة المسابقة." },
    noindex: true,
    srH1: true,
  },
  "/exam/quiz/test": {
    ar: { title: "اختبار نظام المسابقات", description: "صفحة اختبار داخلية." },
    noindex: true,
  },
  "/forms": {
    ar: { title: "الاستبيانات والنماذج", description: "أنشئ استبيانات ونماذج لخدمتك واجمع الردود." },
    en: { title: "Forms & Surveys", description: "Create forms and surveys for your ministry and collect responses." },
  },
  "/forms/[formId]": {
    ar: { title: "استبيان", description: "املأ هذا الاستبيان." },
    noindex: true,
    srH1: true,
  },
  "/preparation": {
    ar: { title: "تحضير الدرس", description: "مساعد ذكي لتحضير دروس مدارس الأحد والاجتماعات." },
    en: { title: "Lesson Preparation", description: "An AI helper for preparing Sunday-school lessons and meetings." },
  },
  "/privacy": {
    ar: { title: "سياسة الخصوصية", description: "كيف نجمع بياناتك ونستخدمها ونحميها." },
    en: { title: "Privacy Policy", description: "How we collect, use and protect your data." },
  },
  "/readings": {
    ar: { title: "قراءات اليوم — القطمارس", description: "قراءات القطمارس اليومية حسب التقويم القبطي." },
    en: { title: "Daily Readings — Katameros", description: "Daily Katameros readings by the Coptic calendar." },
  },
  "/saraha": {
    ar: { title: "صراحة — أسئلة مجهولة للخادم", description: "استقبل أسئلة واستفسارات المخدومين بدون ذكر أسمائهم." },
    en: { title: "Saraha — anonymous questions", description: "Receive anonymous questions from the people you serve." },
    srH1: true,
  },
  "/saraha/[slug]": {
    ar: { title: "أرسل سؤالك", description: "أرسل سؤالك أو استفسارك بدون ذكر اسمك." },
    noindex: true,
    srH1: true,
  },
  "/settings": {
    ar: { title: "الإعدادات", description: "المظهر واللغة والتنبيهات والتخزين بدون إنترنت." },
    en: { title: "Settings", description: "Appearance, language, notifications and offline storage." },
    noindex: true,
  },
  "/synaxarium": {
    ar: { title: "السنكسار اليومي", description: "سير القديسين وتذكارات اليوم حسب التقويم القبطي." },
    en: { title: "Daily Synaxarium", description: "Lives of the saints for each day of the Coptic calendar." },
  },
  "/terms": {
    ar: { title: "شروط الخدمة", description: "شروط استخدام موقع أبونا فلتاؤس." },
    en: { title: "Terms of Service", description: "Terms of use for the Abouna Faltaous site." },
  },
  "/tranim": {
    ar: { title: "الترانيم", description: "مكتبة ترانيم بالكلمات والصوت." },
    en: { title: "Hymns & Songs", description: "A library of Christian songs with lyrics and audio." },
  },
  "/liturgies": {
    ar: {
      title: "قداس اليوم",
      description:
        "قداس اليوم حسب الطقس القبطي: رفع بخور عشية وباكر، صلوات الأجبية، القداس وقداس المؤمنين والتوزيع، مع قراءات القطمارس ومردات الكاهن والشماس والشعب بالقبطي والمعرّب والعربي.",
    },
    en: {
      title: "Today's Divine Liturgy",
      description: "The Coptic Liturgy of the day with its incense prayers, readings and the priest, deacon and people parts in Coptic and Arabic.",
    },
  },
  "/tasbeha": {
    ar: {
      title: "تسبحة اليوم",
      description:
        "تسبحة اليوم (الإبصلمودية): تسبحة عشية ونصف الليل وإبصالية وثيئوطوكية اليوم وذكصولوجيات باكر، وتسبحة كيهك والأعياد في مواسمها، بالقبطي والمعرّب والعربي.",
    },
    en: {
      title: "Today's Midnight Praise (Tasbeha)",
      description: "The Coptic Psalmody of the day: vespers and midnight praises, the day's Psali and Theotokia, and seasonal praises in Coptic and Arabic.",
    },
  },
  "/~offline": {
    ar: { title: "أنت غير متصل بالإنترنت", description: "يمكنك متابعة الصفحات المحفوظة حتى يعود الاتصال." },
    noindex: true,
  },
  // Pages that already export their own metadata but render no <h1>: only the hidden heading is added.
  "/prayers": {
    ar: { title: "الصلوات", description: "" },
    srH1: true,
  },
} satisfies Record<string, Entry>;

export type RouteKey = keyof typeof ROUTE_METADATA;

function localizedPath(route: string, locale: string, params: Record<string, string> = {}) {
  const filled = route.replace(/\[(\w+)\]/g, (_, k: string) => encodeURIComponent(params[k] ?? k));
  return locale === "ar" ? filled : `/${locale}${filled}`; // ar is the default locale (no prefix)
}

/** Title/description/canonical/OG/robots for a route, in the visitor's locale (falls back to Arabic). */
export function routeMetadata(route: RouteKey, locale: string, params?: Record<string, string>): Metadata {
  const entry: Entry = ROUTE_METADATA[route];
  const useEn = locale === "en" && !!entry.en;
  const copy = useEn ? entry.en! : entry.ar;
  const site = useEn ? SITE_EN : SITE_AR;
  const fullTitle = `${copy.title} | ${site}`;
  const path = localizedPath(route, locale, params);

  return {
    title: { absolute: fullTitle },
    ...(copy.description ? { description: copy.description } : {}),
    alternates: { canonical: path },
    openGraph: {
      title: fullTitle,
      ...(copy.description ? { description: copy.description } : {}),
      url: path,
      locale: useEn ? "en_US" : "ar_EG",
      siteName: site,
      type: "website",
    },
    ...(entry.noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Text for the visually-hidden <h1> (only for routes flagged `srH1`), else null. */
export function routeHiddenH1(route: RouteKey, locale: string): string | null {
  const entry: Entry = ROUTE_METADATA[route];
  if (!entry.srH1) return null;
  return (locale === "en" && entry.en ? entry.en : entry.ar).title;
}

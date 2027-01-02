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

const SITE_AR = "أبونا فلتاؤس السرياني";
const SITE_EN = "Abouna Faltaous";

export const ROUTE_METADATA = {
  "/3zat": {
    ar: { title: "العظات والتأملات الروحية", description: "عظات وتأملات صوتية ومرئية لآباء الكنيسة القبطية الأرثوذكسية." },
    en: { title: "Sermons & Meditations", description: "Audio and video sermons from Coptic Orthodox fathers." },
  },
  "/about": {
    ar: { title: "عن أبونا فلتاؤس السرياني", description: "رؤية الموقع ورسالته، ونبذة عن القمص فلتاؤس السرياني، ومميزاته وفريقه." },
    en: { title: "About Abouna Faltaous", description: "The vision of the site, a word about Hegumen Faltaous El-Soryany, its features and its team." },
  },
  "/accessibility": {
    ar: { title: "إمكانية الوصول", description: "التزامنا بإرشادات WCAG 2.1 AA، وأدوات راحة القراءة، واختصارات لوحة المفاتيح، وطريقة الإبلاغ عن عائق." },
    en: { title: "Accessibility", description: "Our WCAG 2.1 AA commitment, reading comfort tools, keyboard shortcuts and how to report a barrier." },
  },
  "/admin": {
    ar: { title: "لوحة التحكم", description: "إدارة الإشعارات والآيات اليومية." },
    en: { title: "Admin", description: "Site administration." },
    noindex: true,
  },
  "/admin/community": {
    ar: { title: "مراجعة المجتمع", description: "المشاركات والتعليقات اللي مستنية قرار، والبلاغات." },
    en: { title: "Community review", description: "Posts and comments waiting for a decision, and reports." },
    noindex: true,
  },
  "/admin/feedback": {
    ar: { title: "صندوق الملاحظات", description: "ملاحظات الزوار واقتراحاتهم." },
    en: { title: "Feedback inbox", description: "Notes and suggestions from visitors." },
    noindex: true,
  },
  "/admin/hymns": {
    ar: { title: "توقيت الألحان", description: "تحديد وقت كل كلمة في تسجيلات الألحان." },
    en: { title: "Hymn timing", description: "Mark when every word of a hymn is sung." },
    noindex: true,
  },
  "/admin/reviews": {
    ar: { title: "إدارة التقييمات", description: "مراجعة تقييمات الزوار والرد عليها." },
    en: { title: "Manage reviews", description: "Review and publish visitor feedback." },
    noindex: true,
  },
  "/agpeya": {
    ar: { title: "الأجبية — صلوات السواعي", description: "صلوات الأجبية القبطية لكل ساعات اليوم مع المزامير والقطع والتحاليل." },
    en: { title: "The Agpeya — Book of Hours", description: "The Coptic Agpeya prayers for every hour of the day." },
  },
  "/al7an": {
    ar: { title: "الألحان القبطية", description: "مكتبة الألحان القبطية بالصوت والنص مع إمكانية الاستماع بدون إنترنت." },
    en: { title: "Coptic Hymns", description: "A library of Coptic hymns with audio and text, available offline." },
  },
  "/auth/forgot-password": {
    ar: { title: "نسيت كلمة المرور", description: "استعادة الدخول إلى حسابك." },
    en: { title: "Forgot password", description: "Recover access to your account." },
    noindex: true,
  },
  "/auth/login": {
    ar: { title: "تسجيل الدخول", description: "سجّل الدخول إلى حسابك في موقع أبونا فلتاؤس السرياني." },
    en: { title: "Sign in", description: "Sign in to your Abouna Faltaous account." },
    noindex: true,
  },
  "/auth/profile": {
    ar: { title: "الملف الشخصي", description: "بيانات حسابك وإعداداته." },
    en: { title: "My account", description: "Your account details." },
    noindex: true,
  },
  "/auth/reset-password": {
    ar: { title: "تعيين كلمة مرور جديدة", description: "اختر كلمة مرور جديدة لحسابك." },
    en: { title: "Set a new password", description: "Choose a new password for your account." },
    noindex: true,
  },
  "/auth/signin": {
    ar: { title: "الدخول إلى الحساب", description: "الدخول إلى حسابك في موقع أبونا فلتاؤس السرياني." },
    en: { title: "Account sign-in", description: "Sign in to your account." },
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
  },
  "/bible/day": {
    ar: { title: "فقرات الاجتماع", description: "أنشئ فقرات آيات لاجتماعك وشاركها بكود." },
    en: { title: "Meeting passages", description: "Build verse passages for your meeting and share them with a code." },
  },
  "/bible/day/[code]": {
    ar: { title: "آيات الاجتماع", description: "فقرات الآيات المختارة لهذا الاجتماع." },
    en: { title: "Verses of the day", description: "Shared Bible verses for a day." },
    noindex: true,
    srH1: true,
  },
  "/bible/favorites": {
    ar: { title: "الآيات المفضلة", description: "الآيات التي حفظتها في المفضلة." },
    en: { title: "Favourite verses", description: "The verses you saved." },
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
    ar: { title: "المساعد الذكي أبونا فلتاؤس السرياني", description: "اسأل عن الكتاب المقدس والعقيدة والطقس والتاريخ الكنسي." },
    en: { title: "Orthodox AI Assistant", description: "Ask about Scripture, dogma, rites and church history." },
  },
  "/class-coordinator": {
    ar: { title: "أمين الفصل", description: "كشكول فصل مدارس الأحد: أسماء المخدومين، الغياب والحضور، الافتقاد، النقاط، التقارير وجدول الخدام. يعمل بدون إنترنت." },
    en: { title: "Class coordinator", description: "The book of a Sunday-school class: names, attendance, visits, points, reports and the servants' rota. Works offline." },
  },
  "/exam/exam-settings": {
    ar: { title: "إعدادات امتحان المجموعات", description: "اختر الفئات وعدد المجموعات والأسئلة لامتحان المجموعات." },
    en: { title: "Group quiz settings", description: "Choose categories and question counts." },
  },
  "/exam/exam-settings/exam-groups": {
    ar: { title: "امتحان المجموعات", description: "مسابقة بين المجموعات على أسئلة كنسية." },
    en: { title: "Group quiz", description: "Run a quiz between groups." },
    noindex: true,
  },
  "/exam/individual-questions": {
    ar: { title: "الأسئلة الفردية — مستويات الشماس", description: "اختبر معلوماتك الكنسية وارتقِ في المستويات من مبتدئ إلى شماس كامل." },
    en: { title: "Solo questions — Deacon levels", description: "Test your church knowledge and level up." },
  },
  "/exam/individual-questions/exam-individual": {
    ar: { title: "ميدان الأسئلة الفردية", description: "أجب عن الأسئلة واجمع النقاط." },
    en: { title: "Solo quiz", description: "Answer the questions and see your score." },
    noindex: true,
  },
  "/exam/quiz/dashboard": {
    ar: { title: "لوحة المسابقات", description: "أنشئ مسابقاتك وأدرها وشاركها بالكود." },
    en: { title: "Quiz dashboard", description: "Create, edit and host group quizzes." },
    noindex: true,
  },
  "/exam/quiz/quiz/[quizId]/host": {
    ar: { title: "إدارة المسابقة", description: "شاشة المسؤول لإدارة المسابقة المباشرة." },
    en: { title: "Host a quiz", description: "Run a live quiz." },
    noindex: true,
  },
  "/exam/quiz/quiz/[quizId]/review": {
    ar: { title: "مراجعة نتيجة المسابقة", description: "راجع الأسئلة والدرجات قبل اعتماد النتيجة." },
    en: { title: "Review the quiz result", description: "Look at the questions and the scores before the result is final." },
    noindex: true,
  },
  "/exam/quiz/quiz/[quizId]/join": {
    ar: { title: "الانضمام إلى المسابقة", description: "اختر اسم فريقك وانضم إلى المسابقة." },
    en: { title: "Join a quiz", description: "Join a live quiz with your name." },
    noindex: true,
  },
  "/exam/quiz/quiz/[quizId]/play": {
    ar: { title: "المسابقة المباشرة", description: "أجب عن أسئلة المسابقة." },
    en: { title: "Play the quiz", description: "Answer the live quiz questions." },
    noindex: true,
    srH1: true,
  },
  "/exam/quiz/test": {
    ar: { title: "اختبار نظام المسابقات", description: "صفحة اختبار داخلية." },
    en: { title: "Quiz engine test", description: "Development harness for the quiz engine." },
    noindex: true,
  },
  "/forms": {
    ar: { title: "استمارات الخدمة", description: "اعمل استمارة حجز رحلة أو بيانات مخدومين أو طلب افتقاد، شارك رابطها وتابع الردود في مكان واحد." },
    en: { title: "Service forms", description: "Make a form for a trip, a class or a visit, share its link and follow the answers in one place." },
  },
  "/forms/[formId]": {
    ar: { title: "استبيان", description: "املأ هذا الاستبيان." },
    en: { title: "Survey", description: "Fill in this survey." },
    noindex: true,
  },
  "/preparation": {
    ar: { title: "نوتة التحضير", description: "حضّر دروس مدارس الأحد والاجتماعات: هدف وآية وقول أب وشرح وتطبيق، محفوظة بدون إنترنت وجاهزة للطباعة والمشاركة." },
    en: { title: "Lesson Preparation", description: "Prepare Sunday-school lessons and meetings: goal, verse, saying, explanation and application. Kept offline, ready to print and share." },
  },
  "/design-concepts": {
    ar: { title: "أفكار لشكل الصفحة الرئيسية", description: "ثلاثة تصميمات تجريبية للصفحة الرئيسية: المخطوطة القبطية، محراب النور، الدير الرقمي." },
    en: { title: "Home Page Design Ideas", description: "Three trial designs for the home page: the Coptic manuscript, the mihrab of light, the digital monastery." },
    noindex: true,
  },
  "/design-concepts/1": {
    ar: { title: "تصميم: المخطوطة القبطية المضيئة", description: "تصميم تجريبي للصفحة الرئيسية: المخطوطة القبطية المضيئة." },
    en: { title: "Design: The Illuminated Coptic Manuscript", description: "A trial design for the home page: The Illuminated Coptic Manuscript." },
    noindex: true,
  },
  "/design-concepts/2": {
    ar: { title: "تصميم: محراب النور", description: "تصميم تجريبي للصفحة الرئيسية: محراب النور." },
    en: { title: "Design: The Mihrab of Light", description: "A trial design for the home page: The Mihrab of Light." },
    noindex: true,
  },
  "/design-concepts/3": {
    ar: { title: "تصميم: الدير الرقمي المعاصر", description: "تصميم تجريبي للصفحة الرئيسية: الدير الرقمي المعاصر." },
    en: { title: "Design: The Contemporary Digital Monastery", description: "A trial design for the home page: The Contemporary Digital Monastery." },
    noindex: true,
  },
  "/servants/library": {
    ar: { title: "وسائل الإيضاح والمصادر للخدام", description: "صور للتلوين وأيقونات، فيديوهات، أفلام صامتة بأسئلة مناقشة، و10 أوامر صور جاهزة لـ Gemini لكل درس وكل مرحلة." },
    en: { title: "Illustrations and Sources for Servants", description: "Colouring pages, icons, videos, silent films with questions, and ten ready Gemini picture prompts for every lesson and age." },
  },
  "/preparation/view": {
    ar: { title: "درس مشترك", description: "درس محضّر شاركه معك خادم." },
    en: { title: "A shared lesson", description: "A prepared lesson that a servant shared with you." },
    noindex: true,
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
    ar: { title: "صندوق الصراحة", description: "رسايل وأسئلة المخدومين للخادم بدون اسم، والرد عليها في الخاص أو للكل." },
    en: { title: "Question box", description: "Messages and questions to a servant without a name, answered in private or for everybody." },
  },
  "/saraha/[slug]": {
    ar: { title: "أرسل سؤالك", description: "أرسل سؤالك أو استفسارك بدون ذكر اسمك." },
    en: { title: "Send your question", description: "Send your question without giving your name." },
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
    ar: { title: "الشروط والأحكام", description: "شروط استخدام موقع أبونا فلتاؤس السرياني." },
    en: { title: "Terms of use", description: "Terms of use for the Abouna Faltaous site." },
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
    en: { title: "You are offline", description: "Saved pages still work until you reconnect." },
    noindex: true,
  },
  "/exam": {
    ar: { title: "نظام الاختبارات الإلكترونية", description: "امتحانات دينية فردية وجماعية حسب المواسم الكنسية." },
    en: { title: "Quizzes & Exams", description: "Solo and group Church quizzes for every season." },
  },
  "/review": {
    ar: { title: "آراء وتقييمات الزوار", description: "قيّم الموقع بالنجوم واقرأ آراء الزوار." },
    en: { title: "Community Reviews", description: "Rate the site and read what others say." },
  },
  "/community": {
    ar: { title: "مجتمع الموقع", description: "أسئلة وتأملات وطلبات صلاة بين أعضاء الموقع، بمراجعة قبل النشر واحترام لكل واحد." },
    en: { title: "Community", description: "Questions, reflections and prayer requests among members, reviewed before publishing." },
  },
  "/community/guidelines": {
    ar: { title: "قواعد مجتمع الموقع", description: "اللي نحب نشوفه في مجتمع الموقع، واللي ما بننشروش، وإزاي بنراجع المشاركات والبلاغات." },
    en: { title: "Community Guidelines", description: "What we welcome in the community, what we do not publish, and how posts and reports are reviewed." },
  },
  "/articles": {
    ar: { title: "المقالات الروحية والكنسية", description: "مقالات ودراسات روحية وطقسية وعقائدية في الإيمان المسيحي الأرثوذكسي وتاريخ الكنيسة." },
    en: { title: "Spiritual & Church Articles", description: "Articles on Orthodox spirituality, rites, doctrine and Church history." },
  },
  "/icon-generator": {
    ar: { title: "مولد الأيقونات الأرثوذكسية الذكي", description: "توليد أيقونات قبطية وبيزنطية بالذكاء الاصطناعي مع التأملات والشروحات وفق التقليد الكنسي الأرثوذكسي." },
    en: { title: "Orthodox Icon Generator", description: "Create Coptic and Byzantine style icons with AI, with a meditation for each icon." },
  },
  "/slides": {
    ar: { title: "صانع العروض التقديمية الأرثوذكسية", description: "أداة ذكية لتوليد وتصميم عروض البوربوينت ودروس مدارس الأحد مع التصدير إلى PPTX." },
    en: { title: "Orthodox Slide Maker", description: "Generate and edit Sunday-school presentations and export them to PPTX." },
  },
  "/customize": {
    ar: { title: "تخصيص الموقع", description: "رتّب الصفحة الرئيسية والاختصارات، واختار الألوان والخط والمسافات لكل قسم." },
    en: { title: "Customize my layout", description: "Arrange the home page and shortcuts, and choose colours, font and spacing for each section." },
    noindex: true,
  },
  "/studio": {
    ar: { title: "استوديو الصور — آيات وأقوال آباء", description: "اعمل صورة جميلة لآية أو قول من أقوال الآباء بقوالب قبطية ومقاسات الستوري والمنشورات، وشاركها على واتساب. يعمل بدون إنترنت." },
    en: { title: "Picture Studio — verses and sayings", description: "Make a picture of a verse or a saying of the Fathers with Coptic templates, ready for stories and posts. Works offline." },
  },
  "/prayers": {
    ar: { title: "الصلوات القبطية", description: "قطمارس وصلوات الكنيسة القبطية الأرثوذكسية كاملة - قداسات ومزامير وتراتيل." },
    en: { title: "Coptic Prayers", description: "Coptic Orthodox prayers, liturgies, psalms and readings." },
  },
} satisfies Record<string, Entry>;

export type RouteKey = keyof typeof ROUTE_METADATA;

/** The address of a route in a language, from the root of the site. */
export function localizedPath(route: string, locale: string, params: Record<string, string> = {}) {
  const filled = route.replace(/\[(\w+)\]/g, (_, k: string) => encodeURIComponent(params[k] ?? k));
  if (locale === "ar") return filled; // ar is the default locale (no prefix)
  return filled === "/" ? `/${locale}` : `/${locale}${filled}`;
}

export function routeCopy(route: RouteKey, locale: string): Copy & { lang: "ar" | "en" } {
  const entry: Entry = ROUTE_METADATA[route];
  return locale !== "ar" && entry.en ? { ...entry.en, lang: "en" } : { ...entry.ar, lang: "ar" };
}

/** Pages search engines may show; the home page is not in the table. */
export const indexableRoutes = (): string[] => ["/", ...Object.keys(ROUTE_METADATA).filter((r) => !(ROUTE_METADATA[r as RouteKey] as Entry).noindex)];

/** hreflang: the same page in Arabic and English (the Coptic interface has the English texts). */
export const languageAlternates = (route: string, params?: Record<string, string>): Record<string, string> => ({
  ar: localizedPath(route, "ar", params),
  en: localizedPath(route, "en", params),
  "x-default": localizedPath(route, "ar", params),
});

/** The picture a shared link shows (WhatsApp, Facebook, X). */
export const shareImage = (lang: "ar" | "en") => ({ url: `/images/og-${lang}.jpg`, width: 1200, height: 630, alt: lang === "ar" ? SITE_AR : SITE_EN });

/** Title/description/canonical/OG/robots for a route, in the visitor's locale (falls back to Arabic). */
export function routeMetadata(route: RouteKey, locale: string, params?: Record<string, string>): Metadata {
  const entry: Entry = ROUTE_METADATA[route];
  const { title, description, lang } = routeCopy(route, locale);
  const site = lang === "en" ? SITE_EN : SITE_AR;
  const fullTitle = `${title} | ${site}`;
  const path = localizedPath(route, locale, params);
  const about = description ? { description } : {};
  const images = [shareImage(lang)];

  // openGraph and twitter replace the layout's whole object, they are not merged with it: each one is complete here.
  return {
    title: { absolute: fullTitle },
    ...about,
    alternates: { canonical: path, ...(!entry.noindex && { languages: languageAlternates(route, params) }) },
    openGraph: { title: fullTitle, ...about, url: path, locale: lang === "en" ? "en_US" : "ar_EG", siteName: site, type: "website", images },
    twitter: { card: "summary_large_image", title: fullTitle, ...about, images },
    ...(entry.noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Text for the visually-hidden <h1> (only for routes flagged `srH1`), else null. */
export function routeHiddenH1(route: RouteKey, locale: string): string | null {
  const entry: Entry = ROUTE_METADATA[route];
  if (!entry.srH1) return null;
  return (locale !== "ar" && entry.en ? entry.en : entry.ar).title;
}

'use client';
import type { ElementType } from "react";

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { normalizeArabicSearch } from '@/lib/arabic-search';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from '@/i18n/navigation';
import {
  FaSearch,
  FaTimes,
  FaChurch,
  FaMusic,
  FaBook,
  FaSun,
  FaFileAlt,
  FaPenFancy,
  FaCog,
  FaArrowRight,
  FaCalendarAlt,
  FaUsers,
} from 'react-icons/fa';
import { useModalA11y } from "@/lib/use-modal-a11y";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

interface SearchItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  href: string;
  icon: ElementType;
  keywords: string[];
  /** English UI (also used for Coptic); search matches both languages. */
  en: { title: string; subtitle: string; category: string; keywords: string[] };
}

const SEARCH_CATALOG: SearchItem[] = [
  {
    id: 'liturgies-basil',
    title: 'القداس الباسيلي',
    subtitle: 'صلوات قداس القديس باسيليوس الكبير ومردات الشماس والكاهن والشعب',
    category: 'القداسات',
    href: '/liturgies',
    icon: FaChurch,
    keywords: ['قداس', 'باسيلي', 'أنافورا', 'خولاجي', 'تقديس', 'مردات'],
    en: {title: "St. Basil Liturgy", subtitle: "Prayers of the Liturgy of St. Basil the Great with the deacon, priest and people responses", category: "Liturgies", keywords: ["mass", "liturgy", "basil", "anaphora", "euchologion"]},
  },
  {
    id: 'liturgies-gregory',
    title: 'القداس الغريغوري',
    subtitle: 'قداس القديس غريغوريوس اللاهوتي وتأملات سر التجسد',
    category: 'القداسات',
    href: '/liturgies',
    icon: FaChurch,
    keywords: ['غريغوري', 'قداس', 'أيها الكائن', 'أعياد سيدية'],
    en: {title: "St. Gregory Liturgy", subtitle: "Liturgy of St. Gregory the Theologian, meditations on the Incarnation", category: "Liturgies", keywords: ["gregory", "liturgy", "mass", "feasts"]},
  },
  {
    id: 'liturgies-cyril',
    title: 'القداس الكيرلسي',
    subtitle: 'قداس القديس كيرلس عمود الدين والأواشي الكبرى',
    category: 'القداسات',
    href: '/liturgies',
    icon: FaChurch,
    keywords: ['كيرلسي', 'مرقسي', 'أواشي', 'مياه الأنهار', 'زروع'],
    en: {title: "St. Cyril Liturgy", subtitle: "Liturgy of St. Cyril (St. Mark) with the great litanies", category: "Liturgies", keywords: ["cyril", "mark", "litanies", "liturgy"]},
  },
  {
    id: 'tasbeha-midnight',
    title: 'تسبحة نصف الليل',
    subtitle: 'الهوسات الأربعة، إبصاليات الأيام، المجمع، والذكصولوجيات',
    category: 'التسبحة',
    href: '/tasbeha',
    icon: FaMusic,
    keywords: ['تسبحة', 'هوس', 'لبش', 'إبصالية', 'ثيؤطوكية', 'تن ثينو', 'آري بسالين'],
    en: {title: "Midnight Praise (Tasbeha)", subtitle: "The four Hoses, Psalis of the days, the Commemoration and the Doxologies", category: "Praise", keywords: ["tasbeha", "praise", "hos", "psali", "theotokia"]},
  },
  {
    id: 'tasbeha-kiahk',
    title: 'تسبحة كيهك',
    subtitle: 'المدائح الكيهكية السبعة وثيؤطوكيات شهر كيهك المبارك',
    category: 'التسبحة',
    href: '/tasbeha',
    icon: FaMusic,
    keywords: ['كيهك', 'عليقة', 'سبعة وسبعة', 'مدائح'],
    en: {title: "Kiahk Praise", subtitle: "The seven Kiahk hymns and Theotokias of the blessed month of Kiahk", category: "Praise", keywords: ["kiahk", "koiak", "praise", "hymns"]},
  },
  {
    id: 'slides-builder',
    title: 'صانع العروض التقديمية (Slides & PowerPoint)',
    subtitle: 'توليد عروض بوربوينت لمدارس الأحد والخدمة بالذكاء الاصطناعي مع التصدير',
    category: 'الأدوات الذكية',
    href: '/slides',
    icon: FaFileAlt,
    keywords: ['بوربوينت', 'slides', 'powerpoint', 'مدارس الأحد', 'عروض', 'دروس'],
    en: {title: "Slides & PowerPoint builder", subtitle: "AI-made Sunday-school and service presentations, with export", category: "Smart tools", keywords: ["slides", "powerpoint", "sunday school", "presentation", "lessons"]},
  },
  {
    id: 'al7an-player',
    title: 'الألحان القبطية والهزات',
    subtitle: 'مكتبة الألحان القبطية الصوتية مع النوتات الموسيقية والهزات',
    category: 'الألحان',
    href: '/al7an',
    icon: FaMusic,
    keywords: ['لحن', 'ألحان', 'هزات', 'صوتيات', 'أرشيف', 'طقس سنوي', 'صوم كبير'],
    en: {title: "Coptic hymns (Al7an)", subtitle: "Audio library of Coptic hymns with music notation", category: "Hymns", keywords: ["hymns", "al7an", "audio", "annual", "great lent"]},
  },
  {
    id: 'agpeya-prayers',
    title: 'الأجبية المقدسة (صلوات السواعي)',
    subtitle: 'صلوات الساعات السبع من باكر إلى صلاة الستار ونوم',
    category: 'الصلوات',
    href: '/agpeya',
    icon: FaSun,
    keywords: ['أجبية', 'مزامير', 'باكر', 'غروب', 'نوم', 'نصف الليل', 'سواعي'],
    en: {title: "Agpeya (Book of Hours)", subtitle: "The seven canonical hours, from Prime to the Veil and Compline", category: "Prayers", keywords: ["agpeya", "psalms", "prime", "vespers", "compline", "hours"]},
  },
  {
    id: 'bible-reader',
    title: 'الكتاب المقدس والبحث الذكي',
    subtitle: 'العهدين القديم والجديد والأسفار القانونية الثانية والتفاسير',
    category: 'الكتاب المقدس',
    href: '/bible',
    icon: FaBook,
    keywords: ['إنجيل', 'مزمور', 'عهد جديد', 'عهد قديم', 'تفسير'],
    en: {title: "Holy Bible & smart search", subtitle: "Old and New Testaments, deuterocanonical books and commentaries", category: "Holy Bible", keywords: ["bible", "gospel", "psalm", "new testament", "old testament", "commentary"]},
  },
  {
    id: 'synaxarium-today',
    title: 'السنكسار اليومي وقصص الشهداء',
    subtitle: 'سير القديسين والشهداء وأعياد الكنيسة القبطية الأرثوذكسية اليومية',
    category: 'التاريخ الكنسي',
    href: '/synaxarium',
    icon: FaChurch,
    keywords: ['سنكسار', 'قديسين', 'شهداء', 'تاريخ', 'تذكار'],
    en: {title: "Daily Synaxarium", subtitle: "Lives of the saints and martyrs and the feasts of the Coptic Orthodox Church", category: "Church history", keywords: ["synaxarium", "saints", "martyrs", "history", "commemoration"]},
  },
  {
    id: 'chat-bot',
    title: 'المساعد الآبائي الذكي (AI Orthodox Assistant)',
    subtitle: 'إجابة الأسئلة اللاهوتية والطقسية وفق العقيدة وتفاسير الآباء والـ RAG',
    category: 'المساعد الذكي',
    href: '/chat',
    icon: FaChurch,
    keywords: ['شات', 'ذكاء اصطناعي', 'آباء', 'تفسير', 'عقيدة', 'أسئلة'],
    en: {title: "Patristic AI assistant", subtitle: "Answers theological and liturgical questions from the Church Fathers, with sources", category: "AI assistant", keywords: ["chat", "ai", "fathers", "commentary", "doctrine", "questions"]},
  },
  {
    id: 'icon-generator',
    title: 'مولد الأيقونات القبطية والبيزنطية',
    subtitle: 'رسم وتوليد أيقونات مسيحية بالذكاء الاصطناعي بنمط إيساك فانوس والبيزنطي',
    category: 'الأدوات الذكية',
    href: '/icon-generator',
    icon: FaChurch,
    keywords: ['أيقونات', 'إيساك فانوس', 'بيزنطي', 'توليد صور', 'فن كنسي'],
    en: {title: "Coptic & Byzantine icon generator", subtitle: "AI-drawn Christian icons in the Isaac Fanous and Byzantine styles", category: "Smart tools", keywords: ["icons", "isaac fanous", "byzantine", "image", "church art"]},
  },
  {
    id: 'preparation-notes',
    title: 'نوتة التحضير الذكية للخدام والكهنة',
    subtitle: 'تحضير الدروس والوعظات مع مراجع الآيات وأقوال الآباء',
    category: 'الخدمة',
    href: '/preparation',
    icon: FaFileAlt,
    keywords: ['تحضير', 'درس', 'وعظة', 'خادم', 'ملاحظات'],
    en: {title: "Lesson preparation notes", subtitle: "Prepare lessons and sermons with verses and sayings of the Fathers", category: "Service", keywords: ["preparation", "lesson", "sermon", "servant", "notes"]},
  },
  {
    id: 'exam-dashboard',
    title: 'الامتحانات والمسابقات الدينية',
    subtitle: 'مسابقات فردية وجماعية وبنك أسئلة الكتاب المقدس والطقس',
    category: 'التعليم',
    href: '/exam/quiz/dashboard',
    icon: FaPenFancy,
    keywords: ['امتحان', 'مسابقة', 'أسئلة', 'كويز', 'نقاط'],
    en: {title: "Quizzes & exams", subtitle: "Individual and group quizzes from a Bible and liturgy question bank", category: "Education", keywords: ["exam", "quiz", "questions", "kahoot", "points"]},
  },
  {
    id: 'coptic-calendar',
    title: 'التقويم القبطي ومناسبات 5 سنوات',
    subtitle: 'حساب الأعياد والأصوام، نغمة اليوم (سنوي، فرايحي، حزايني)، وروابط القطمارس والسنكسار',
    category: 'الطقس والتقويم',
    href: '/calendar',
    icon: FaCalendarAlt,
    keywords: ['تقويم', 'أعياد', 'أصوام', 'قطمارس', 'عيد القيامة', 'توت', 'كيهك', 'طوبة', 'برمهات'],
    en: {title: "Coptic calendar (5 years)", subtitle: "Feasts and fasts, the day's tune (annual, joyful, sorrowful), Katameros and Synaxarium links", category: "Rite & calendar", keywords: ["calendar", "feasts", "fasts", "katameros", "easter", "tout", "kiahk"]},
  },
  {
    id: 'class-coordinator',
    title: 'أمين فصل (توزيع الخدمة والمهام)',
    subtitle: 'توزيع ذكي وعادل لمهام الخدمة، منع التكرار، وتصدير Word و PDF و WhatsApp',
    category: 'الخدمة',
    href: '/class-coordinator',
    icon: FaUsers,
    keywords: ['أمين فصل', 'خدام', 'جدول', 'توزيع', 'غياب', 'مدارس الأحد', 'word', 'pdf'],
    en: {title: "Class coordinator", subtitle: "Fair duty rosters for servants, no repeats, Word/PDF/WhatsApp export", category: "Service", keywords: ["coordinator", "servants", "schedule", "roster", "sunday school", "word", "pdf"]},
  },
  {
    id: 'church-forms',
    title: 'استبيانات واستمارات الخدمة (Church Forms)',
    subtitle: 'استمارات بيانات بنمط Google Forms ومظهر كنسي مع ملخص تحليلي للردود',
    category: 'الخدمة',
    href: '/forms',
    icon: FaFileAlt,
    keywords: ['استبيان', 'استمارة', 'فورم', 'بيانات المخدومين', 'إحصائيات'],
    en: {title: "Church forms & surveys", subtitle: "Google-Forms-style forms with a church look and a response summary", category: "Service", keywords: ["survey", "form", "forms", "statistics"]},
  },
  {
    id: 'saraha-box',
    title: 'صندوق الصراحة والاعترافات السرية',
    subtitle: 'طرح أسئلة للمخدومين بسرية تامة مع خلفيات كنسية ورسائل بركة مخصصة',
    category: 'الخدمة والشباب',
    href: '/saraha',
    icon: FaChurch,
    keywords: ['صراحة', 'سؤال سري', 'اعتراف', 'مخدومين', 'خادم'],
    en: {title: "Honest questions box", subtitle: "Anonymous questions for youth with church backgrounds and blessing messages", category: "Service & youth", keywords: ["anonymous", "question", "saraha", "youth", "servant"]},
  },
  {
    id: 'settings-page',
    title: 'الإعدادات والمظهر',
    subtitle: 'تخصيص المظهر (فاتح / داكن / ذهبي)، الإشعارات، واللغات',
    category: 'النظام',
    href: '/settings',
    icon: FaCog,
    keywords: ['إعدادات', 'مظهر', 'ثيم', 'إشعارات', 'لغة', 'كاش'],
    en: {title: "Settings & appearance", subtitle: "Theme (light / dark / gold), notifications and languages", category: "System", keywords: ["settings", "appearance", "theme", "notifications", "language", "cache"]},
  },
];

const norm = (v: string) => normalizeArabicSearch(v).toLowerCase();

export default function GlobalSearchModal({ isOpen, onClose }: Props) {
  const t = useTranslations("Search");
  const locale = useLocale();
  const dialogRef = useModalA11y(onClose, t("label"));
  const [query, setQuery] = useState('');
  const router = useRouter();

  // Arabic-aware matching (hamza/taa marbuta/diacritics, Arabic-Indic digits, zero-width characters),
  // in both languages: an English visitor may still type an Arabic word and vice versa.
  const q = norm(query.trim());
  const filteredItems = SEARCH_CATALOG.filter((item) => {
    if (!q) return true;
    return [item.title, item.subtitle, item.category, ...item.keywords, item.en.title, item.en.subtitle, item.en.category, ...item.en.keywords].some((f) => norm(f).includes(q));
  });

  if (!isOpen) return null;

  const handleSelect = (href: string) => {
    router.push(href);
    onClose();
  };
  const view = (item: SearchItem) => (locale === "ar" ? item : { ...item, ...item.en });

  return (
    <AnimatePresence>
      <div ref={dialogRef} className="fixed inset-0 z-50 flex items-start justify-center p-2 sm:p-4 pt-16 sm:pt-20 bg-black/75 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: -20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: -20 }}
          className="relative w-full max-w-2xl bg-neutral-900 border border-amber-500/30 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        >
          {/* Search Header */}
          <div className="flex items-center gap-2 p-2 border-b border-neutral-800 bg-neutral-950">
            <FaSearch aria-hidden className="text-amber-400 text-lg shrink-0" />
            <input
              type="search"
              aria-label={t("label")}
              placeholder={t("placeholder")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="flex-1 bg-transparent text-white text-sm md:text-base outline-hidden placeholder-neutral-400"
              autoFocus
            />
            <button
              type="button"
              onClick={onClose}
              aria-label={t("close")}
              className="p-2 text-neutral-400 hover:text-white rounded-lg transition"
            >
              <FaTimes aria-hidden />
            </button>
          </div>

          {/* Results List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-2" role="list">
            {filteredItems.length === 0 ? (
              <div role="status" className="text-center py-8 text-neutral-400 space-y-2">
                <FaSearch aria-hidden className="mx-auto text-2xl opacity-40" />
                <p className="text-sm break-words">{t("noResults", { query })}</p>
              </div>
            ) : (
              filteredItems.map((raw) => {
                const item = view(raw);
                const Icon = item.icon;
                return (
                  <button
                    type="button"
                    role="listitem"
                    key={item.id}
                    onClick={() => handleSelect(item.href)}
                    className="w-full text-start p-2 rounded-xl bg-neutral-950/40 hover:bg-neutral-800 border border-neutral-800/80 hover:border-amber-500/30 flex items-center justify-between gap-12 transition group"
                  >
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-neutral-800 group-hover:bg-amber-500/20 text-amber-400 border border-neutral-700 group-hover:border-amber-500/40 transition">
                        <Icon aria-hidden className="text-base" />
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white text-sm group-hover:text-amber-300 transition">
                            {item.title}
                          </span>
                          <span className="text-[10px] px-4 py-1 rounded-full bg-neutral-800 text-neutral-300 border border-neutral-700">
                            {item.category}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-400 line-clamp-1">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>

                    <FaArrowRight aria-hidden className="text-xs text-neutral-500 group-hover:text-amber-400 rtl:rotate-180 transition shrink-0" />
                  </button>
                );
              })
            )}
          </div>

          {/* Footer Bar */}
          <div className="p-4 border-t border-neutral-800 bg-neutral-950 flex items-center justify-between text-[11px] text-neutral-400">
            <span>{t("hint")}</span>
            <span className="font-mono">{t("escHint")}</span>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

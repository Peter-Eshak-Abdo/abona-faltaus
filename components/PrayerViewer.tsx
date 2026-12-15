'use client';
import { saveLastReading } from "@/lib/last-reading";
import ArLabel from "@/components/ArLabel";
import { useRouter } from "@/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";

import { useState, useEffect } from 'react';
import type { FileContext, LocalizedText, DatastoreSection, DatastoreReading } from '@/lib/coptic-service';
import { getDisplayName } from '@/lib/mappings';

type Props = {
  context: FileContext;
  nextDirectoryLink: string | null;
};

// ترتيب القراءات الطقسي
const LITURGY_KEYS = [
  { key: 'vespers-psalm', label: 'مزمور العشية', en: 'Vespers Psalm' },
  { key: 'vespers-gospel', label: 'إنجيل العشية', en: 'Vespers Gospel' },
  { key: 'evening-doxology', label: 'ذكصولوجية العشية', en: 'Vespers Doxology' },
  { key: 'matins-prophecies', label: 'نبوات باكر', en: 'Matins Prophecies' },
  { key: 'matins-psalm', label: 'مزمور باكر', en: 'Matins Psalm' },
  { key: 'matins-gospel', label: 'إنجيل باكر', en: 'Matins Gospel' },
  { key: 'morning-doxology', label: 'ذكصولوجية باكر', en: 'Matins Doxology' },
  { key: 'pauline-epistle', label: 'البولس', en: 'Pauline Epistle' },
  { key: 'catholic-epistle', label: 'الكاثوليكون', en: 'Catholic Epistle' },
  { key: 'acts-of-the-apostles', label: 'الإبركسيس', en: 'Praxis (Acts)' },
  { key: 'synaxarium', label: 'السنكسار', en: 'Synaxarium' },
  { key: 'liturgy-psalm', label: 'مزمور القداس', en: 'Liturgy Psalm' },
  { key: 'liturgy-gospel', label: 'إنجيل القداس', en: 'Liturgy Gospel' },
  { key: 'prophecies', label: 'النبوات', en: 'Prophecies' },
  { key: 'jonah-prayer', label: 'صلاة يونان', en: 'Prayer of Jonah' }
];

export default function PrayerViewer({ context, nextDirectoryLink }: Props) {
  const t = useTranslations("PrayerFiles");
  const locale = useLocale();
  const { data, siblings, currentIndex, prev, next, parentPath } = context;
  const router = useRouter();

  // إعدادات اللغة (Default State)
  const [showCoptic, setShowCoptic] = useState(true);
  const [showArabic, setShowArabic] = useState(true);
  const [showEnglish, setShowEnglish] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // --------------------------------------------------------------------------
  // منطق السحب (Swipe) المحسن
  // --------------------------------------------------------------------------
  const [touchStart, setTouchStart] = useState<{ x: number, y: number } | null>(null);

  // تحميل مسبق للصفحات التالية والسابقة لسرعة التنقل
  const hrefOf = (f: string) => `/prayers?path=${parentPath ? `${parentPath}/${f}` : f}`;
  const prevHref = prev ? hrefOf(prev) : null;
  // After the last file of a folder, "next" continues with the following folder.
  const nextHref = next ? hrefOf(next) : nextDirectoryLink ? `/prayers?path=${nextDirectoryLink}` : null;
  useEffect(() => {
    if (prevHref) router.prefetch(prevHref);
    if (nextHref) router.prefetch(nextHref);
  }, [prevHref, nextHref, router]);

  const currentFile = siblings[currentIndex];
  useEffect(() => {
    if (!currentFile) return;
    saveLastReading({ href: `/prayers?path=${parentPath ? `${parentPath}/${currentFile}` : currentFile}`, title: getDisplayName(currentFile.replace(".json", "")) });
  }, [currentFile, parentPath]);

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStart({
      x: e.touches[0].clientX,
      y: e.touches[0].clientY
    });
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStart) return;

    const dx = e.changedTouches[0].clientX - touchStart.x;
    const dy = e.changedTouches[0].clientY - touchStart.y;
    setTouchStart(null);
    // Ignore vertical scrolling, and swipes that start at the screen edge (iOS uses them for back/forward).
    const fromEdge = touchStart.x < 24 || touchStart.x > window.innerWidth - 24;
    if (fromEdge || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    // Right-to-left book: dragging the page to the right turns to the next one.
    const target = dx > 0 ? nextHref : prevHref;
    if (target) router.push(target);
  };

  const goToFile = (f: string) => {
    router.push(hrefOf(f));
    setMenuOpen(false);
  };

  // --------------------------------------------------------------------------
  // Renderers (دوال العرض)
  // --------------------------------------------------------------------------

  // 1. عارض وحدة النص (سطر واحد بكل اللغات المتاحة)
  const TextUnit = ({ content, isGrid = false, index = 0 }: { content: LocalizedText, isGrid?: boolean, index?: number }) => {
    // تحديد عدد الأعمدة بناء على اللغات المفعلة
    const activeLangs = [showCoptic, showArabic, showEnglish].filter(Boolean).length;

    // تصميم الشبكة (للصلوات)
    const gridLayout = `grid px-0.5 border-b ${activeLangs === 3 ? 'md:grid-cols-3' : activeLangs === 2 ? 'md:grid-cols-2' : 'grid-cols-1'
      } ${index % 2 === 0 ? 'bg-white' : 'bg-gray-300'}`;

    // تصميم القائمة (للقراءات)
    const listLayout = `flex flex-col px-0.5 border-b last:border-0 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'} p-0.5 rounded`;
    const wrapperClass = isGrid ? gridLayout : listLayout;

    return (
      <div className={wrapperClass}>
        {showArabic && content.arabic && (
          <div lang="ar" dir="rtl" className={`font-serif text-gray-800 text-lg leading-loose ${isGrid ? 'text-center md:text-right' : 'text-center'}`}>
            {content.arabic}
          </div>
        )}
        {showCoptic && content.coptic && (
          <div lang="cop" dir="ltr" className={`font-coptic text-blue-900 leading-loose text-base/4 ${isGrid ? 'text-center md:text-left' : 'text-center'}`}>
            {content.coptic}
          </div>
        )}
        {showEnglish && content.english && (
          <div className={`text-gray-600 text-base/2 ${isGrid ? 'text-center md:text-left' : 'text-center'}`}>
            {content.english}
          </div>
        )}
      </div>
    );
  };

  // 2. نمط الصلوات (Prayer Style - Grid)
  // يستخدم عندما نجد Sections في الملف
  const renderPrayerStyle = (sections: DatastoreSection[]) => {
    return sections.map((section, idx: number) => (
      <div key={idx} className="mb-2">
        {section.title && <h3 className="text-center font-bold text-gray-400 mb-2">{section.title}</h3>}
        <div className="border rounded-lg overflow-hidden shadow-sm">
          {section.verses && Array.isArray(section.verses) && section.verses.map((verse, vIdx: number) => (
            <TextUnit key={vIdx} content={verse} index={vIdx} isGrid={true} />
          ))}
        </div>
      </div>
    ));
  };

  // 3. نمط القراءات (Reading Style - List)
  // يستخدم عندما نجد مفاتيح قطمارس (Vespers, Gospel, etc.)
  const renderReadingStyle = (readingKeys: typeof LITURGY_KEYS) => {
    return readingKeys.map((item) => {
      const readingData = data[item.key] as DatastoreReading[] | undefined;
      // التأكد أن البيانات مصفوفة
      if (!readingData || !Array.isArray(readingData)) return null;

      return (
        <section key={item.key} className="mb-2 border rounded-xl overflow-hidden shadow bg-white">
          <div className="bg-blue-900 text-white p-2 text-center font-bold text-xl">
            {locale === "ar" ? item.label : item.en}
          </div>

          <div className="p-2">
            {readingData.map((block, bIdx: number) => (
              <div key={bIdx} className="">
                {/* عنوان القراءة */}
                {block.title && (
                  <div className="bg-amber-50 border border-amber-100 p-2 rounded text-center mx-auto w-fit">
                    {showArabic && block.title.arabic && <h4 className="font-bold text-gray-800">{block.title.arabic}</h4>}
                    {showCoptic && block.title.coptic && <p lang="cop" dir="ltr" className="font-coptic text-blue-800">{block.title.coptic}</p>}
                    {showEnglish && block.title.english && <p className="text-sm text-gray-500">{block.title.english}</p>}
                  </div>
                )}

                {/* نص القراءة (المصفوفة المتداخلة) */}
                {block.text && Array.isArray(block.text) && (
                  <div>
                    {block.text.map((paragraph, pIdx: number) => (
                      <TextUnit key={pIdx} content={paragraph} index={pIdx} isGrid={false} />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    });
  };

  // --------------------------------------------------------------------------
  // Main Logic (تحديد نوع العرض)
  // --------------------------------------------------------------------------

  // هل الملف صلاة عادية؟ (لو فيه sections)
  const isPrayer = data && 'sections' in data && Array.isArray(data.sections);

  // هل الملف قراءات؟ (لو فيه أي مفتاح من مفاتيح القطمارس)
  const availableReadings = LITURGY_KEYS.filter(k => data && k.key in data);
  const isReading = availableReadings.length > 0;

  // استخراج عنوان الصفحة
  let pageTitle = { arabic: 'عرض', english: 'View', coptic: '' };
  if (data && data.title) pageTitle = { ...pageTitle, ...data.title };

  return (
    <div className="flex flex-col min-h-[calc(100vh-100px)]">
      {/* Top Navbar */}
      <div className="bg-white p-4 shadow-sm border-b sticky top-0 z-20 flex justify-between items-center gap-4">
        {/* Dropdown File Switcher */}
        <div className="relative">
          <button onClick={() => setMenuOpen(!menuOpen)} className="flex items-center gap-2 p-2 bg-gray-100 rounded-lg text-sm font-bold truncate max-w-full">
            <ArLabel>{getDisplayName(siblings[currentIndex]?.replace('.json', ''))}</ArLabel> ▼
          </button>
          {menuOpen && (
            <div className="absolute top-full right-0 w-64 max-h-[60vh] overflow-y-auto bg-white dark:bg-zinc-900 shadow-xl border border-stone-200 dark:border-zinc-800 z-50 rounded-xl mt-2 p-1">
              {siblings.map((f, i) => (
                <button key={f} onClick={() => goToFile(f)} className={`w-full text-right p-1.5 rounded-lg border-b text-xs ${i === currentIndex ? 'bg-blue-50 font-bold border-r-4 border-r-blue-600' : ''}`}>
                  <ArLabel>{getDisplayName(f.replace('.json', ''))}</ArLabel>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Language Checkboxes */}
        <div className="flex gap-2 text-xs font-bold bg-gray-50 p-2 rounded-lg border">
          <label className="flex items-center cursor-pointer select-none"><input type="checkbox" checked={showArabic} onChange={e => setShowArabic(e.target.checked)} /> <span>{t("arabic")}</span></label>
          <label className="flex items-center cursor-pointer select-none"><input type="checkbox" checked={showCoptic} onChange={e => setShowCoptic(e.target.checked)} /> <span>Copt</span></label>
          <label className="flex items-center cursor-pointer select-none"><input type="checkbox" checked={showEnglish} onChange={e => setShowEnglish(e.target.checked)} /> <span>Eng</span></label>
        </div>
      </div>

      {/* Main Content Body */}
      <div
        className="flex-1 p-2 md:p-2 bg-gray-100">
        <article
          className="max-w-8xl mx-auto bg-white rounded-2xl shadow-lg overflow-hidden min-h-[600px]"
          /* touch-pan-y: يخبر المتصفح أن العنصر يقبل السكرول العمودي، مما يحسن الأداء */
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >

          {/* Header */}
          <header className="bg-blue-50 p-2 text-center border-b">
            {showCoptic && pageTitle.coptic && <h1 lang="cop" dir="ltr" className="text-2xl font-bold font-coptic text-blue-900">{pageTitle.coptic}</h1>}
            {showArabic && pageTitle.arabic && <h2 className="text-xl font-bold font-serif text-gray-800">{pageTitle.arabic}</h2>}
            {showEnglish && pageTitle.english && <h3 className="text-sm text-gray-500">{pageTitle.english}</h3>}
          </header>

          <div className="p-2 md:p-2">
            {isPrayer ? (
              renderPrayerStyle(data.sections ?? [])
            ) : isReading ? (
              renderReadingStyle(availableReadings)
            ) : (
              <div className="text-center text-gray-400">
                <p className="text-4xl mb-2">📂</p>
                <p>{t("noContent")}</p>
                <details className="mt-4 text-xs text-left bg-gray-50 p-4 rounded dir-ltr overflow-auto">
                  <summary>Raw JSON Structure</summary>
                  <pre>{JSON.stringify(data, null, 2)}</pre>
                </details>
              </div>
            )}
          </div>

        </article>
      </div>

      {/* Footer Info */}
      <div className="text-center py-2 bg-gray-50 text-gray-400 text-xs border-t">
        {t("fileOf", { n: currentIndex + 1, total: siblings.length })}
      </div>
    </div>
  );
}

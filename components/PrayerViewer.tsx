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
    const gridLayout = `grid gap-x-4 px-3 py-1 border-b border-border ${activeLangs === 3 ? 'md:grid-cols-3' : activeLangs === 2 ? 'md:grid-cols-2' : 'grid-cols-1'
      } ${index % 2 === 0 ? 'bg-card' : 'bg-muted/50'}`;

    // تصميم القائمة (للقراءات)
    const listLayout = `flex flex-col border-b border-border last:border-0 ${index % 2 === 0 ? 'bg-card' : 'bg-muted'} px-3 py-1`;
    const wrapperClass = isGrid ? gridLayout : listLayout;

    return (
      <div className={wrapperClass}>
        {showArabic && content.arabic && (
          <div lang="ar" dir="rtl" className={`font-heading text-foreground text-lg leading-loose ${isGrid ? 'text-center md:text-start' : 'text-center'}`}>
            {content.arabic}
          </div>
        )}
        {showCoptic && content.coptic && (
          <div lang="cop" dir="ltr" className={`font-coptic text-primary-readable leading-loose text-lg ${isGrid ? 'text-center md:text-left' : 'text-center'}`}>
            {content.coptic}
          </div>
        )}
        {showEnglish && content.english && (
          <div className={`text-muted-foreground text-base leading-relaxed ${isGrid ? 'text-center md:text-left' : 'text-center'}`}>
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
        {section.title && <h3 className="text-center font-bold text-muted-foreground mb-2">{section.title}</h3>}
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
        <section key={item.key} className="mb-2 border rounded-xl overflow-hidden shadow bg-card">
          <div className="bg-primary text-primary-foreground p-2 text-center font-bold text-xl">
            {locale === "ar" ? item.label : item.en}
          </div>

          <div className="p-2">
            {readingData.map((block, bIdx: number) => (
              <div key={bIdx} className="">
                {/* عنوان القراءة */}
                {block.title && (
                  <div className="bg-primary/10 border border-primary/30 p-2 rounded text-center mx-auto w-fit">
                    {showArabic && block.title.arabic && <h4 className="font-bold text-foreground">{block.title.arabic}</h4>}
                    {showCoptic && block.title.coptic && <p lang="cop" dir="ltr" className="font-coptic text-primary-readable">{block.title.coptic}</p>}
                    {showEnglish && block.title.english && <p className="text-sm text-muted-foreground">{block.title.english}</p>}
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
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 p-3 sm:p-4">
      {/* Top Navbar */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2">
        {/* Dropdown File Switcher */}
        <div className="relative">
          <button onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} className="flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold">
            <ArLabel>{getDisplayName(siblings[currentIndex]?.replace('.json', ''))}</ArLabel> ▼
          </button>
          {menuOpen && (
            <div className="absolute top-full start-0 w-64 max-h-[60dvh] overflow-y-auto bg-card shadow-xl border border-border z-50 rounded-xl mt-2 p-1">
              {siblings.map((f, i) => (
                <button key={f} onClick={() => goToFile(f)} className={`w-full min-h-11 px-3 text-start rounded-lg text-sm ${i === currentIndex ? 'bg-primary/10 font-bold border-s-4 border-s-primary' : ''}`}>
                  <ArLabel>{getDisplayName(f.replace('.json', ''))}</ArLabel>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Language Checkboxes */}
        <div className="flex gap-3 rounded-xl border border-border bg-card px-3 text-sm font-bold">
          <label className="flex min-h-11 items-center gap-2 cursor-pointer select-none"><input type="checkbox" className="size-4 accent-primary" checked={showArabic} onChange={e => setShowArabic(e.target.checked)} /> <span>{t("arabic")}</span></label>
          <label className="flex min-h-11 items-center gap-2 cursor-pointer select-none"><input type="checkbox" className="size-4 accent-primary" checked={showCoptic} onChange={e => setShowCoptic(e.target.checked)} /> <span>{t("coptic")}</span></label>
          <label className="flex min-h-11 items-center gap-2 cursor-pointer select-none"><input type="checkbox" className="size-4 accent-primary" checked={showEnglish} onChange={e => setShowEnglish(e.target.checked)} /> <span>{t("english")}</span></label>
        </div>
      </div>

      {/* Main Content Body */}
      <div
        className="flex-1">
        <article
          className="mx-auto min-h-[60vh] overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
          /* touch-pan-y: يخبر المتصفح أن العنصر يقبل السكرول العمودي، مما يحسن الأداء */
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >

          {/* Header */}
          <header className="bg-primary/10 p-2 text-center border-b">
            {showCoptic && pageTitle.coptic && <p lang="cop" dir="ltr" className="text-2xl font-bold font-coptic text-primary-readable">{pageTitle.coptic}</p>}
            {showArabic && pageTitle.arabic && <h2 className="text-xl font-bold font-heading text-foreground">{pageTitle.arabic}</h2>}
            {showEnglish && pageTitle.english && <h3 className="text-sm text-muted-foreground">{pageTitle.english}</h3>}
          </header>

          <div className="p-2 md:p-2">
            {isPrayer ? (
              renderPrayerStyle(data.sections ?? [])
            ) : isReading ? (
              renderReadingStyle(availableReadings)
            ) : (
              <div className="text-center text-muted-foreground">
                <p className="text-4xl mb-2">📂</p>
                <p>{t("noContent")}</p>
                <details className="mt-4 text-xs text-left bg-muted p-4 rounded dir-ltr overflow-auto">
                  <summary>Raw JSON Structure</summary>
                  <pre>{JSON.stringify(data, null, 2)}</pre>
                </details>
              </div>
            )}
          </div>

        </article>
      </div>

      {/* Footer Info */}
      <div className="text-center py-2 bg-muted text-muted-foreground text-xs border-t">
        {t("fileOf", { n: currentIndex + 1, total: siblings.length })}
      </div>
    </div>
  );
}

import PageHeader from "@/components/shell/PageHeader";
import { PageShell } from "@/components/shell/PageShell";
import { ChevronLeft, FileText, Folder } from "lucide-react";
import ArLabel from "@/components/ArLabel";
import { Link, redirect } from "@/i18n/navigation";
import { explorePath } from '@/lib/coptic-service';
import { getLocale, getTranslations } from 'next-intl/server';
import ActionableErrorCard from "@/components/errors/ActionableErrorCard";
import CopticFontPreload from "@/components/CopticFontPreload";
import PrayerViewer from '@/components/PrayerViewer';
import { getDisplayName } from '@/lib/mappings';

type Props = {
  searchParams: Promise<{ [key: string]: string | undefined }>;
};

async function getNextDirectoryStart(currentPath: string): Promise<string | null> {
  const parts = currentPath.split('/').filter(Boolean);

  // إذا كنا في الجذر أو مستوى واحد، لا نحتاج انتقال معقد حالياً
  if (parts.length < 2) return null;

  const currentFolder = parts[parts.length - 1]; // المجلد الحالي الذي نتصفحه (مثلاً 01-offering)
  const parentPath = parts.slice(0, -1).join('/'); // المجلد الأب (مثلاً liturgy-st-basil)

  // نجلب محتويات المجلد الأب لنعرف ترتيب المجلدات
  const parentContent = await explorePath(parentPath);

  if (parentContent.type === 'directory') {
    // نأخذ فقط المجلدات ونرتبها
    const folders = parentContent.items
      .filter(i => i.type === 'directory')
      .map(i => i.path.split('/').pop() || ''); // نأخذ اسم المجلد فقط

    const currentIndex = folders.indexOf(currentFolder);

    // إذا وجدنا مجلد تالي
    if (currentIndex !== -1 && currentIndex < folders.length - 1) {
      const nextFolderName = folders[currentIndex + 1];
      const nextFolderPath = `${parentPath}/${nextFolderName}`;

      // الآن نحتاج أول ملف داخل هذا المجلد التالي
      const nextFolderContent = await explorePath(nextFolderPath);
      if (nextFolderContent.type === 'directory' && nextFolderContent.items.length > 0) {
        // نرجح أول ملف أو مجلد داخل المجلد التالي
        return nextFolderContent.items[0].path;
      }
    }
  }
  return null;
}

export default async function PrayersPage({ searchParams }: Props) {
  const t = await getTranslations('PrayerFiles');
  const resolvedParams = await searchParams;
  const currentPath = resolvedParams.path || '';

  // 1. جلب البيانات
  const result = await explorePath(currentPath);

  // 2. التحويل التلقائي
  if (result.type === 'redirect') {
    redirect({ href: `/prayers?path=${result.path}`, locale: await getLocale() });
  }

  // حساب مسار العودة
  const pathParts = currentPath.split('/').filter(Boolean);
  const parentPath = pathParts.slice(0, -1).join('/');

  // --- المنطق الجديد: الانتقال للمجلد التالي ---
  let nextDirectoryPath: string | null = null;

  // نحسب المجلد التالي فقط إذا كنا نعرض ملفاً (File View)
  if (result.type === 'file') {
     // نقوم بحساب المسار للمجلد التالي (والد الملف الحالي هو المجلد الذي نبحث عن أخيه)
     // ملاحظة: currentPath يشير للملف. parentPath يشير للمجلد الحالي.
     // نحن نريد "أخو" parentPath.
     nextDirectoryPath = await getNextDirectoryStart(parentPath);
  }

  return (
    <>
      <CopticFontPreload />
      <PageHeader title={currentPath ? <ArLabel>{getDisplayName(pathParts[pathParts.length - 1])}</ArLabel> : t("title")} backHref="/">
        {currentPath && <nav aria-label={t("root")} className="scrollbar-none flex items-center gap-2 overflow-x-auto whitespace-nowrap text-sm">
          <Link href="/prayers" className="min-h-9 content-center font-bold text-primary-readable hover:underline">{t("root")}</Link>
          {pathParts.map((part, idx) => (
            <span key={idx} className="flex items-center gap-2 text-muted-foreground">
              <span aria-hidden>/</span>
              <Link href={`/prayers?path=${pathParts.slice(0, idx + 1).join('/')}`} className="min-h-9 content-center hover:text-foreground">
                <ArLabel>{getDisplayName(part)}</ArLabel>
              </Link>
            </span>
          ))}
        </nav>}
      </PageHeader>

      {/* Error View */}
      {result.type === 'error' && (
        <ActionableErrorCard className="m-4" code="server.not_found" title={result.message} component="prayers" doing="open prayer" />
      )}

      {/* Directory View (عرض المجلدات) */}
      {result.type === 'directory' && (
        <PageShell>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((item) => {
              const Icon = item.type === 'directory' ? Folder : FileText;
              return (
                <li key={item.path}>
                  <Link
                    href={`/prayers?path=${item.path}`}
                    className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-card p-3 text-card-foreground shadow-sm transition-colors hover:bg-muted"
                  >
                    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary-readable">
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1 font-bold leading-snug">
                      <ArLabel>{getDisplayName(item.name)}</ArLabel>
                    </span>
                    <ChevronLeft aria-hidden className="size-5 shrink-0 text-muted-foreground ltr:rotate-180" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </PageShell>
      )}

      {/* File View (عرض الملف) */}
      {result.type === 'file' && (
        <PrayerViewer
            context={result.context}
            nextDirectoryLink={nextDirectoryPath} // مررنا الرابط الجديد هنا
        />
      )}
    </>
  );
}

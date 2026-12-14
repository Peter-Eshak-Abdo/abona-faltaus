"use client";

// Route-level error boundary for every localized page. A crash in one feature (a failed fetch,
// a broken data chunk, an external service being down — or being offline) shows this themed
// fallback inside the normal header/footer instead of a white screen.
import { useEffect } from "react";
import { RefreshCw, Home, WifiOff } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useOnlineStatus } from "@/lib/use-stored-state";

export default function LocaleError({ error, retry }: { error: unknown; retry: () => void }) {
  const online = useOnlineStatus();

  useEffect(() => {
    console.error("Route error boundary:", error);
  }, [error]);

  return (
    <div data-page-main className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-6 px-6 py-16 text-center" dir="rtl">
      <div className="grid size-16 place-items-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
        {online ? <RefreshCw className="size-8" /> : <WifiOff className="size-8" />}
      </div>
      <h1 className="text-2xl font-bold text-foreground">
        {online ? "تعذر عرض هذه الصفحة الآن" : "أنت غير متصل بالإنترنت"}
      </h1>
      <p className="leading-relaxed text-muted-foreground">
        {online
          ? "حدث خطأ مؤقت أثناء تحميل المحتوى. يمكنك المحاولة مرة أخرى أو الرجوع للصفحة الرئيسية."
          : "هذا الجزء يحتاج اتصالاً بالإنترنت. الأجبية والكتاب المقدس والقداس والألحان المحفوظة تعمل بدون إنترنت."}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          حاول مرة أخرى
        </button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-5 font-semibold text-foreground transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Home className="size-4" aria-hidden="true" />
          الصفحة الرئيسية
        </Link>
      </div>
    </div>
  );
}

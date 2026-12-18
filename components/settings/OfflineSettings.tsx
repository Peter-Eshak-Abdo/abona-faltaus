"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BookOpen, Check, Church, CloudDownload, Hand, Headphones, Music, RotateCcw, Smartphone, type LucideIcon } from "lucide-react";
import { toast } from "@/lib/toast";
import InstallApp from "@/components/settings/InstallApp";
import { SettingRow } from "@/components/settings/rows";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { clearOffline, downloadSections, OFFLINE_SECTIONS, offlineStatus, offlineSupported, type DownloadProgress, type OfflineSection, type OfflineStatus } from "@/lib/offline-library";
import { useIsClient, useOnlineStatus } from "@/lib/use-stored-state";

const ICONS: Record<OfflineSection, LucideIcon> = { app: Smartphone, bible: BookOpen, agpeya: Hand, liturgies: Church, tasbeha: Music, hymns: Headphones };
const megabytes = (bytes: number) => (bytes / 1_048_576).toFixed(1);
type Row = OfflineStatus | "unknown" | undefined;

/** What works without a connection, section by section, and how to save the rest. */
export default function OfflineSettings() {
  const t = useTranslations("Prefs.offline");
  const tSection = useTranslations("Home.sections");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const nameOf = (section: OfflineSection) => (section === "app" ? t("mainPages") : tSection(section));
  const prefix = locale === "ar" ? "" : `/${locale}`;
  const online = useOnlineStatus();
  const supported = useIsClient() && offlineSupported();
  const [status, setStatus] = useState<Partial<Record<OfflineSection, Row>>>({});
  const [busy, setBusy] = useState<readonly OfflineSection[]>([]);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [checked, setChecked] = useState<{ files: number; bytes: number } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    for (const section of OFFLINE_SECTIONS)
      offlineStatus(section, prefix).then(
        (s) => !cancelled && setStatus((prev) => ({ ...prev, [section]: s })),
        () => !cancelled && setStatus((prev) => ({ ...prev, [section]: "unknown" })),
      );
    return () => {
      cancelled = true;
    };
  }, [supported, prefix, version]);

  const save = async (sections: readonly OfflineSection[]) => {
    setBusy(sections);
    setChecked(null);
    try {
      const result = await downloadSections(sections, prefix, (p) => {
        setProgress(p);
        setStatus((prev) => ({ ...prev, [p.section]: { saved: p.saved, total: p.total } }));
      });
      if (result.missing.length) toast.error(t("incomplete", { count: result.missing.length }), { report: { code: "offline.download", component: "OfflineSettings" } });
      else setChecked(result);
    } catch {
      toast.error(t("failed"), { report: { code: "offline.download", component: "OfflineSettings" } });
    }
    setProgress(null);
    setBusy([]);
    setVersion((v) => v + 1);
  };

  const clear = async () => {
    await clearOffline();
    toast.success(t("cleared"));
    // The next load fetches the current version of the app.
    window.location.reload();
  };

  return (
    <>
      <SettingRow label={t("connection")}>
        <Badge variant={online ? "secondary" : "destructive"}>{online ? tCommon("online") : tCommon("offline")}</Badge>
      </SettingRow>
      <div className="space-y-3 py-4">
        <ul className="grid gap-2 sm:grid-cols-2">
          {OFFLINE_SECTIONS.map((section) => {
            const Icon = ICONS[section];
            const s = status[section];
            const known = s && s !== "unknown" ? s : null;
            const full = !!known && known.total !== null && known.saved >= known.total;
            return (
              <li key={section} data-offline={section} className="flex min-h-16 items-center gap-3 rounded-2xl border border-border p-3">
                <Icon aria-hidden className="size-5 shrink-0 text-primary-readable" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{nameOf(section)}</p>
                  <div className="text-sm text-muted-foreground" aria-live="off">
                    {!supported ? (
                      t("unsupported")
                    ) : s === undefined ? (
                      <Skeleton className="mt-1 h-4 w-24" />
                    ) : !known ? (
                      t("unknown")
                    ) : known.total === null ? (
                      t("hymnsSaved", { count: known.saved })
                    ) : full ? (
                      t("ready")
                    ) : known.saved === 0 ? (
                      t("notSaved")
                    ) : (
                      t("partly", { percent: Math.floor((known.saved / (known.total || 1)) * 100) })
                    )}
                  </div>
                </div>
                {section === "hymns" ? (
                  <Button asChild variant="ghost" size="icon" className="rounded-full">
                    <Link href="/al7an" aria-label={t("chooseHymns")} title={t("chooseHymns")}>
                      <CloudDownload aria-hidden />
                    </Link>
                  </Button>
                ) : full ? (
                  <Check aria-hidden className="mx-3 size-5 shrink-0 text-success" />
                ) : (
                  <Button type="button" variant="ghost" size="icon" className="rounded-full" disabled={!supported || !online || busy.length > 0} aria-busy={busy.includes(section)} onClick={() => void save([section])} aria-label={t("save", { name: nameOf(section) })}>
                    <CloudDownload aria-hidden className={busy.includes(section) ? "motion-safe:animate-pulse" : undefined} />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-sm leading-relaxed text-muted-foreground">{t("hint")}</p>
        {progress && (
          <div className="space-y-2" data-testid="offline-progress">
            <div
              role="progressbar"
              aria-label={t("saving")}
              aria-valuemin={0}
              aria-valuemax={progress.all}
              aria-valuenow={progress.done}
              className="h-2 overflow-hidden rounded-full bg-muted"
            >
              <div className="h-full origin-left bg-primary transition-transform duration-200 rtl:origin-right" style={{ transform: `scaleX(${progress.done / (progress.all || 1)})` }} />
            </div>
            <p className="text-sm tabular-nums text-muted-foreground">{t("progress", { done: progress.done, total: progress.all, size: megabytes(progress.bytes) })}</p>
          </div>
        )}
        <div role="status">
          {checked && (
            <p data-testid="offline-verified" className="flex items-start gap-2 rounded-2xl bg-success/10 p-3 text-sm font-bold text-success">
              <Check aria-hidden className="mt-1 size-4 shrink-0" />
              {t("verified", { count: checked.files, size: megabytes(checked.bytes) })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={!supported || !online || busy.length > 0} onClick={() => void save(OFFLINE_SECTIONS.filter((s) => s !== "hymns"))}>
            <CloudDownload aria-hidden /> {busy.length ? t("saving") : t("saveAll")}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!supported || !online || busy.length > 0}
            onClick={() => {
              if (window.confirm(t("clearConfirm"))) void clear();
            }}
          >
            <RotateCcw aria-hidden /> {t("clear")}
          </Button>
        </div>
      </div>
      <InstallApp />
    </>
  );
}

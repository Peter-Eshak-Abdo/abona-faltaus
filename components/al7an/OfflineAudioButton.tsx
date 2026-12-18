"use client";
import React, { useState, useEffect } from "react";
import { Download, Check, Trash2, Loader2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { useTranslations } from "next-intl";
import { errorMessage, serverMessage } from "@/lib/error-message";
import { deleteAudio, downloadAudio, findCachedAudioUrl } from "@/lib/audio-cache";

interface OfflineAudioButtonProps {
  src: string;
  title: string;
}


export default function OfflineAudioButton({ src, title }: OfflineAudioButtonProps) {
  const tx = useTranslations("Misc");
  const t = useTranslations('Al7an.offline');
  const [isOfflineReady, setIsOfflineReady] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);

  const cleanSrc = src ? src.trim() : "";
  const audioUrl = `https://archive.org/download/abona-faltaus-audio/${encodeURIComponent(cleanSrc + ".mp3")}`;
  const r2Url = `https://pub-08244638454a477bbf9f9548b1fdb3b5.r2.dev/al7an/${encodeURIComponent(cleanSrc + ".mp3")}`;

  // فحص هل الملف موجود بالفعل في الكاش
  useEffect(() => {
    let isMounted = true;
    const checkCache = async () => {
      if (typeof window === "undefined" || !("caches" in window) || !cleanSrc) return;
      try {
        const match = await findCachedAudioUrl([audioUrl, r2Url]);
        if (isMounted) {
          setIsOfflineReady(!!match);
        }
      } catch (err) {
        console.error("Cache check error:", err);
      }
    };

    checkCache();
    return () => {
      isMounted = false;
    };
  }, [cleanSrc, audioUrl, r2Url]);

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDownloading) return;

    if (!("caches" in window)) {
      toast.error(t('notSupported'));
      return;
    }

    try {
      setIsDownloading(true);
      setDownloadProgress(0);
      toast.info(t('downloading', { title }));

      // archive.org sends CORS headers (a readable, complete copy); R2 is tried second.
      await downloadAudio([audioUrl, r2Url], undefined, (done, total) => setDownloadProgress(Math.round((done / total) * 100)));
      setIsOfflineReady(true);
      toast.success(t('saved'));
    } catch (err) {
      console.error("Audio download error:", err);
      toast.error(serverMessage(errorMessage(err), tx("theHymnCouldNotBeSaved")));
    } finally {
      setIsDownloading(false);
      setDownloadProgress(0);
    }
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteAudio([audioUrl, r2Url]);
      setIsOfflineReady(false);
      toast.info(t('removed'));
    } catch (err) {
      console.error("Cache delete error:", err);
    }
  };

  if (isOfflineReady) {
    return (
      <div className="flex items-center gap-1">
        <span
          className="flex items-center gap-1 text-xs text-success-foreground bg-success border border-transparent px-2 py-1 rounded-full font-medium shadow-xs"
          title={t('readyBtn')}
        >
          <Check size={13} className="text-success-foreground" />
          <span>{t('readyBtn')}</span>
        </span>
        <button
          type="button"
          onClick={handleDelete}
          aria-label={t('deleteBtn')}
          className="grid size-9 place-items-center text-muted-foreground hover:text-danger hover:bg-danger/15 rounded-full transition-colors"
          title={t('deleteBtn')}
        >
          <Trash2 size={13} />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={isDownloading}
      className={`flex min-h-9 items-center gap-1 text-xs px-3 py-1 rounded-full font-medium transition-all shadow-xs ${
        isDownloading
          ? "bg-primary/10 text-primary-readable border border-primary/30 cursor-wait"
          : "bg-card hover:bg-muted text-foreground border border-border hover:border-border active:scale-95"
      }`}
      title={t('saveBtn')}
    >
      {isDownloading ? (
        <>
          <Loader2 size={13} className="animate-spin text-primary-readable" />
          <span>{downloadProgress}%</span>
        </>
      ) : (
        <>
          <Download size={13} className="text-muted-foreground group-hover:text-foreground" />
          <span>{t('saveBtn')}</span>
        </>
      )}
    </button>
  );
}

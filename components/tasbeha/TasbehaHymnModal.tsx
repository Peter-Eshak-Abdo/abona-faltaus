'use client';

import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import {
  FaPlay,
  FaPause,
  FaTimes,
  FaMusic,
  FaFileImage,
  FaExternalLinkAlt,
  FaExpand,
  FaCompress,
} from 'react-icons/fa';
import { TasbehaHymnRef } from '@/lib/tasbeha/types';
import Link from 'next/link';

interface Props {
  hymn: TasbehaHymnRef | null;
  onClose: () => void;
}

export default function TasbehaHymnModal({ hymn, onClose }: Props) {
  const [isPlaying, setIsPlaying] = useState(Boolean(hymn?.src));
  // A newly opened hymn starts playing (state adjusted during render, not in an effect).
  const [shownHymn, setShownHymn] = useState(hymn);
  if (hymn !== shownHymn) {
    setShownHymn(hymn);
    if (hymn?.src) setIsPlaying(true);
  }
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showHazat, setShowHazat] = useState(true);
  const [isFullScreenImage, setIsFullScreenImage] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const getAudioSrc = (src: string) => {
    return `https://pub-08244638454a477bbf9f9548b1fdb3b5.r2.dev/al7an/${encodeURIComponent(
      src.trim() + '.mp3'
    )}`;
  };

  const fallbackAudioSrc = (src: string) => {
    return `https://archive.org/download/abona-faltaus-audio/${encodeURIComponent(
      src.trim() + '.mp3'
    )}`;
  };

  if (!hymn) return null;

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play();
      setIsPlaying(true);
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
      setDuration(audioRef.current.duration || 0);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = val;
      setCurrentTime(val);
    }
  };

  const formatTime = (sec: number) => {
    if (isNaN(sec)) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 20 }}
          className="relative w-full max-w-2xl bg-neutral-900 border border-blue-500/30 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          dir="rtl"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-neutral-800 bg-neutral-950/80">
            <div className="flex items-center gap-2 text-blue-400">
              <FaMusic className="text-xl" />
              <div>
                <h3 className="font-bold text-lg text-white">{hymn.name}</h3>
                <span className="text-xs text-neutral-400">
                  {hymn.duration ? `المدة: ${hymn.duration}` : 'لحن التسبحة ومذكرة الهزات'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href={`/al7an`}
                className="p-2 text-xs bg-neutral-800 hover:bg-blue-600/20 text-neutral-300 rounded-lg flex items-center gap-4 transition"
                title="فتح في صفحة الألحان الشاملة"
              >
                <FaExternalLinkAlt />
                <span className="hidden sm:inline">صفحة الألحان</span>
              </Link>
              <button
                onClick={onClose}
                className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition"
              >
                <FaTimes />
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-2 space-y-2">
            {/* Audio Player Bar */}
            {hymn.src && (
              <div className="bg-neutral-950/60 p-2 rounded-xl border border-neutral-800 flex flex-col gap-2">
                <audio
                  ref={audioRef}
                  src={getAudioSrc(hymn.src)}
                  autoPlay
                  onTimeUpdate={handleTimeUpdate}
                  onEnded={() => setIsPlaying(false)}
                  onError={() => {
                    if (audioRef.current) {
                      audioRef.current.src = fallbackAudioSrc(hymn.src!);
                      audioRef.current.play().catch(() => {});
                    }
                  }}
                />

                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={togglePlay}
                    className="w-10 h-10 rounded-full bg-linear-to-r from-blue-500 to-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-blue-500/20 hover:scale-105 transition shrink-0"
                  >
                    {isPlaying ? <FaPause /> : <FaPlay className="mr-0.5 text-xs" />}
                  </button>

                  <div className="flex-1 space-y-2">
                    <input
                      type="range"
                      min={0}
                      max={duration || 100}
                      value={currentTime}
                      onChange={handleSeek}
                      className="w-full accent-blue-500 cursor-pointer h-6 bg-neutral-800 rounded-lg"
                    />
                    <div className="flex justify-between text-xs text-neutral-400 font-mono">
                      <span>{formatTime(currentTime)}</span>
                      <span>{formatTime(duration)}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Hazat Musical Sheet Toggle & Display */}
            {hymn.hazatSrc && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => setShowHazat(!showHazat)}
                    className="flex items-center gap-2 text-sm font-bold text-blue-400 hover:text-blue-300"
                  >
                    <FaFileImage />
                    <span>مذكرة الهزات الموسيقية</span>
                  </button>
                  <button
                    onClick={() => setIsFullScreenImage(!isFullScreenImage)}
                    className="text-xs text-neutral-400 hover:text-white flex items-center gap-1"
                  >
                    <FaExpand />
                    <span>تكبير المذكرة</span>
                  </button>
                </div>

                {showHazat && (
                  <div
                    className={`relative rounded-xl overflow-hidden border border-neutral-800 bg-neutral-950 ${
                      isFullScreenImage ? 'fixed inset-16 z-50 flex items-center justify-center bg-black/95' : 'h-64'
                    }`}
                  >
                    {isFullScreenImage && (
                      <button
                        onClick={() => setIsFullScreenImage(false)}
                        className="absolute top-4 left-4 z-50 p-2 bg-neutral-800 text-white rounded-full"
                      >
                        <FaCompress />
                      </button>
                    )}
                    <Image
                      src={hymn.hazatSrc}
                      alt={hymn.name}
                      fill
                      className="object-contain"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

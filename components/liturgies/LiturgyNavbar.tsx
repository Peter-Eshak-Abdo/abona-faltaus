'use client';
import type { ElementType } from "react";

import { useState } from 'react';
import {
  FaChurch,
  FaUserTie,
  FaUsers,
  FaColumns,
  FaThList,
  FaSearch,
  FaTv,
  FaTimes,
} from 'react-icons/fa';
import { useTranslations } from 'next-intl';
import BackButton from '@/components/navigation/BackButton';
import type {
  LiturgyLanguage,
  LiturgyLayoutMode,
  LiturgySummary,
  ParticipantRole,
} from '@/lib/liturgies/types';

interface Props {
  liturgies: LiturgySummary[];
  activeIndex: number;
  loadingIndex: number | null;
  onSelectLiturgy: (l: LiturgySummary) => void;
  activeRole: ParticipantRole;
  onSelectRole: (r: ParticipantRole) => void;
  enabledLanguages: Record<LiturgyLanguage, boolean>;
  onToggleLanguage: (lang: LiturgyLanguage) => void;
  layoutMode: LiturgyLayoutMode;
  onToggleLayout: (m: LiturgyLayoutMode) => void;
  fontSize: 'sm' | 'base' | 'lg' | 'xl';
  onChangeFontSize: (s: 'sm' | 'base' | 'lg' | 'xl') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenPresentation: () => void;
}

export default function LiturgyNavbar({
  liturgies,
  activeIndex,
  loadingIndex,
  onSelectLiturgy,
  activeRole,
  onSelectRole,
  enabledLanguages,
  onToggleLanguage,
  layoutMode,
  onToggleLayout,
  fontSize,
  onChangeFontSize,
  searchQuery,
  onSearchChange,
  onOpenPresentation,
}: Props) {
  const t = useTranslations('Liturgies');
  const [showSearch, setShowSearch] = useState(false);

  const roles: { id: ParticipantRole; label: string; icon: ElementType; color: string }[] = [
    { id: 'all', label: t('roles.all'), icon: FaChurch, color: 'text-neutral-300' },
    { id: 'priest', label: t('roles.priest'), icon: FaChurch, color: 'text-amber-400' },
    { id: 'deacon', label: t('roles.deacon'), icon: FaUserTie, color: 'text-emerald-400' },
    { id: 'people', label: t('roles.people'), icon: FaUsers, color: 'text-blue-400' },
  ];

  return (
    <div className="sticky top-0 z-30 bg-neutral-950/90 backdrop-blur-md border-b border-neutral-800 shadow-xl" dir="rtl">
      {/* 1. Top Bar: Liturgies Tabs Selector */}
      <div className="px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar border-b border-white/5">
        <div className="flex items-center gap-2 shrink-0">
          <BackButton
            className="p-2 rounded-xl bg-neutral-900 text-neutral-300 hover:bg-neutral-800 hover:text-white border border-neutral-800 transition flex items-center justify-center shrink-0"
            iconSize={16}
            title="الرجوع للصفحة السابقة"
          />
          {liturgies.map((lit) => {
            const isActive = activeIndex === lit.index;
            const isLoading = loadingIndex === lit.index;
            return (
              <button
                key={lit.index}
                onClick={() => onSelectLiturgy(lit)}
                disabled={loadingIndex !== null}
                aria-pressed={isActive}
                aria-busy={isLoading}
                className={`px-1 py-0.5 rounded-xl text-xs md:text-sm font-bold whitespace-nowrap transition-all duration-200 flex items-center gap-0.5 ${
                  isActive
                    ? 'bg-linear-to-r from-amber-500 to-amber-600 text-neutral-950 shadow-md shadow-amber-500/20 scale-102'
                    : 'bg-neutral-900 text-neutral-300 hover:bg-neutral-800 hover:text-white border border-neutral-800'
                }`}
              >
                <FaChurch className={`${isActive ? 'text-neutral-950' : 'text-amber-400'} ${isLoading ? 'animate-pulse' : ''}`} />
                <span>{lit.title.arabic}</span>
              </button>
            );
          })}
        </div>

        {/* Presentation Fullscreen Button */}
        <button
          onClick={onOpenPresentation}
          className="shrink-0 px-2 py-2 rounded-xl text-xs md:text-sm font-bold bg-neutral-900 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-8 transition"
          title={t('presentationTitle')}
        >
          <FaTv className="text-amber-400" />
          <span className="hidden sm:inline">{t('presentationMode')}</span>
        </button>
      </div>

      {/* 2. Controls & Filter Bar */}
      <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        {/* Participant Role Switcher */}
        <div className="flex items-center bg-neutral-900 p-1 rounded-xl border border-neutral-800 shrink-0">
          {roles.map((r) => {
            const isSelected = activeRole === r.id;
            const Icon = r.icon;
            return (
              <button
                key={r.id}
                onClick={() => onSelectRole(r.id)}
                className={`px-0.5 py-0.5 rounded-lg text-xs font-bold transition flex items-center gap-0.5 ${
                  isSelected
                    ? 'bg-neutral-800 text-white shadow-xs border border-white/10'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Icon className={isSelected ? r.color : 'text-neutral-500'} />
                <span>{r.label}</span>
              </button>
            );
          })}
        </div>

        {/* Language Toggles */}
        <div className="flex items-center gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800 shrink-0 text-xs">
          <button
            onClick={() => onToggleLanguage('arabic')}
            className={`px-0.5 py-0.5 rounded-lg font-bold transition ${
              enabledLanguages.arabic
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'text-neutral-500 hover:text-neutral-300'
            }`}
          >
            {t('languages.arabic')}
          </button>
          <button
            onClick={() => onToggleLanguage('coptic_arabic')}
            className={`px-0.5 py-0.25 rounded-lg font-bold transition ${
              enabledLanguages.coptic_arabic
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'text-neutral-500 hover:text-neutral-300'
            }`}
          >
            {t('languages.copticArabic')}
          </button>
          <button
            onClick={() => onToggleLanguage('coptic')}
            className={`px-0.5 py-0.25 rounded-lg font-bold transition font-coptic ${
              enabledLanguages.coptic
                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                : 'text-neutral-500 hover:text-neutral-300'
            }`}
          >
            {t('languages.coptic')}
          </button>
          <button
            onClick={() => onToggleLanguage('english')}
            className={`px-0.5 py-0.25 rounded-lg font-bold transition ${
              enabledLanguages.english
                ? 'bg-neutral-700 text-white border border-neutral-600'
                : 'text-neutral-500 hover:text-neutral-300'
            }`}
          >
            {t('languages.english')}
          </button>
        </div>

        {/* Layout & Font Size Controllers */}
        <div className="flex items-center gap-2">
          {/* Columns / Stacked View */}
          <div className="hidden sm:flex items-center bg-neutral-900 p-2 rounded-xl border border-neutral-800">
            <button
              onClick={() => onToggleLayout('columns')}
              className={`p-0.5 rounded-lg text-xs transition ${
                layoutMode === 'columns' ? 'bg-neutral-800 text-amber-400' : 'text-neutral-500'
              }`}
              title={t('layoutColumns')}
            >
              <FaColumns />
            </button>
            <button
              onClick={() => onToggleLayout('stacked')}
              className={`p-0.5 rounded-lg text-xs transition ${
                layoutMode === 'stacked' ? 'bg-neutral-800 text-amber-400' : 'text-neutral-500'
              }`}
              title={t('layoutStacked')}
            >
              <FaThList />
            </button>
          </div>

          {/* Font Size Adjuster */}
          <div className="flex items-center bg-neutral-900 p-2 rounded-xl border border-neutral-800 text-xs">
            {(['sm', 'base', 'lg', 'xl'] as const).map((s) => (
              <button
                key={s}
                onClick={() => onChangeFontSize(s)}
                className={`px-0.5 py-0.5 rounded-md font-bold transition ${
                  fontSize === s
                    ? 'bg-amber-500 text-neutral-950'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {s === 'sm' ? 'A-' : s === 'base' ? 'A' : s === 'lg' ? 'A+' : 'A++'}
              </button>
            ))}
          </div>

          {/* Search Button / Input */}
          <div className="relative">
            {showSearch ? (
              <div className="flex items-center gap-2 bg-neutral-900 border border-neutral-700 rounded-xl px-2 py-2">
                <input
                  type="text"
                  placeholder={t('searchPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  className="bg-transparent text-white text-xs outline-hidden w-32 md:w-48 placeholder-neutral-500"
                  autoFocus
                />
                <button
                  onClick={() => {
                    setShowSearch(false);
                    onSearchChange('');
                  }}
                  className="text-neutral-400 hover:text-white text-xs"
                >
                  <FaTimes />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowSearch(true)}
                className="p-2 bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white rounded-xl border border-neutral-800 transition text-xs"
                title={t('searchTooltip')}
              >
                <FaSearch />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

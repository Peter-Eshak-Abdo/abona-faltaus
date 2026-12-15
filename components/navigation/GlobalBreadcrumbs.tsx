'use client';
import type { ElementType } from "react";

import { usePathname } from '@/i18n/navigation';
import { Link } from '@/i18n/navigation';
import { FaHome, FaChevronLeft, FaChurch, FaMusic, FaBook, FaFileAlt, FaCog, FaSun, FaPenFancy } from 'react-icons/fa';
import { useTranslations } from 'next-intl';

const ROUTE_META: Record<string, { labelKey: string; icon?: ElementType }> = {
  slides: { labelKey: 'slides', icon: FaFileAlt },
  liturgies: { labelKey: 'liturgies', icon: FaChurch },
  tasbeha: { labelKey: 'tasbeha', icon: FaMusic },
  al7an: { labelKey: 'hymns', icon: FaMusic },
  bible: { labelKey: 'bible', icon: FaBook },
  agpeya: { labelKey: 'agpeya', icon: FaSun },
  synaxarium: { labelKey: 'synaxarium', icon: FaChurch },
  preparation: { labelKey: 'preparation', icon: FaFileAlt },
  exam: { labelKey: 'exams', icon: FaPenFancy },
  settings: { labelKey: 'settings', icon: FaCog },
  articles: { labelKey: 'articles', icon: FaFileAlt },
  chat: { labelKey: 'chat', icon: FaChurch },
  'icon-generator': { labelKey: 'icons', icon: FaChurch },
  prayers: { labelKey: 'prayers', icon: FaChurch },
  auth: { labelKey: 'auth', icon: FaCog },
};

export default function GlobalBreadcrumbs() {
  const pathname = usePathname();
  const tHome = useTranslations('Home');
  const tNav = useTranslations('Chrome');

  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  return (
    <nav className="flex items-center gap-4 text-xs text-neutral-400 overflow-x-auto no-scrollbar whitespace-nowrap" aria-label={tNav("breadcrumbs")}>
      <Link
        href="/"
        className="flex items-center gap-2 text-neutral-400 hover:text-amber-400 transition"
        title={tNav("home")}
      >
        <FaHome aria-hidden className="text-xs" />
        <span className="hidden sm:inline">{tNav("home")}</span>
      </Link>

      {segments.map((seg, idx) => {
        const isLast = idx === segments.length - 1;
        const href = `/${segments.slice(0, idx + 1).join('/')}`;
        const meta = ROUTE_META[seg];

        let label = seg;
        if (meta) label = tHome(`sections.${meta.labelKey}`);

        const Icon = meta?.icon;

        return (
          <div key={href} className="flex items-center gap-4">
            <FaChevronLeft className="ltr:rotate-180 text-[9px] text-neutral-600 shrink-0" />
            {isLast ? (
              <span className="font-bold text-neutral-100 flex items-center gap-2">
                {Icon && <Icon className="text-[11px] text-amber-400" />}
                <span>{label}</span>
              </span>
            ) : (
              <Link
                href={href}
                className="text-neutral-400 hover:text-amber-400 flex items-center gap-2 transition"
              >
                {Icon && <Icon className="text-[11px] text-neutral-500" />}
                <span>{label}</span>
              </Link>
            )}
          </div>
        );
      })}
    </nav>
  );
}

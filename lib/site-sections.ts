/** Every section of the site, in one list: the home wheel and the site menu are both built from it. */
import {
  BookHeart,
  BookMarked,
  BookOpen,
  Brush,
  CalendarDays,
  Church,
  ClipboardList,
  Hand,
  Image as ImageIcon,
  Lightbulb,
  MessageCircleHeart,
  MessagesSquare,
  Music,
  NotebookPen,
  Presentation,
  ScrollText,
  Settings,
  Sun,
  Trophy,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type SectionGroup = "prayer" | "word" | "service";

export interface SiteSection {
  /** Key under `Home.sections` in messages/*.json. */
  key: string;
  /** One letter for saved arrangements (lib/layout-prefs.ts): never change or reuse one. */
  code: string;
  href: string;
  icon: LucideIcon;
  group: SectionGroup;
  /** Shown on the home page (the menu lists all of them). */
  home: boolean;
}

export const SITE_SECTIONS: readonly SiteSection[] = [
  { key: "liturgies", code: "l", href: "/liturgies", icon: Church, group: "prayer", home: true },
  { key: "tasbeha", code: "t", href: "/tasbeha", icon: Music, group: "prayer", home: true },
  { key: "agpeya", code: "a", href: "/agpeya", icon: Hand, group: "prayer", home: true },
  { key: "hymns", code: "h", href: "/al7an", icon: Music, group: "prayer", home: true },
  { key: "bible", code: "b", href: "/bible", icon: BookOpen, group: "word", home: true },
  { key: "readings", code: "r", href: "/readings", icon: ScrollText, group: "word", home: true },
  { key: "synaxarium", code: "s", href: "/synaxarium", icon: Sun, group: "word", home: true },
  { key: "calendar", code: "d", href: "/calendar", icon: CalendarDays, group: "word", home: true },
  { key: "chat", code: "c", href: "/chat", icon: MessagesSquare, group: "service", home: true },
  { key: "preparation", code: "p", href: "/preparation", icon: NotebookPen, group: "service", home: true },
  { key: "library", code: "g", href: "/servants/library", icon: Lightbulb, group: "service", home: true },
  { key: "exams", code: "e", href: "/exam/quiz/dashboard", icon: Trophy, group: "service", home: true },
  { key: "coordinator", code: "k", href: "/class-coordinator", icon: Users, group: "service", home: true },
  { key: "forms", code: "f", href: "/forms", icon: ClipboardList, group: "service", home: true },
  { key: "community", code: "m", href: "/community", icon: UsersRound, group: "service", home: true },
  { key: "saraha", code: "o", href: "/saraha", icon: MessageCircleHeart, group: "service", home: true },
  { key: "dailyVerse", code: "v", href: "/daily-verse", icon: BookHeart, group: "word", home: false },
  { key: "articles", code: "n", href: "/articles", icon: BookMarked, group: "word", home: false },
  { key: "icons", code: "i", href: "/icon-generator", icon: ImageIcon, group: "service", home: false },
  { key: "studio", code: "u", href: "/studio", icon: Brush, group: "word", home: false },
  { key: "slides", code: "w", href: "/slides", icon: Presentation, group: "service", home: false },
];

export const SECTION_GROUPS: readonly SectionGroup[] = ["prayer", "word", "service"];

export const SETTINGS_SECTION = { key: "settings", href: "/settings", icon: Settings } as const;

/** Legal and information pages: linked from the menu, Settings and the home page footer. */
export const INFO_LINKS = [
  { key: "about", href: "/about" },
  { key: "accessibility", href: "/accessibility" },
  { key: "privacy", href: "/privacy" },
  { key: "terms", href: "/terms" },
] as const;

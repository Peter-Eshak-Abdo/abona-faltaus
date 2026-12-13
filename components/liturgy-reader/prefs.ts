import type { LiturgicalTune } from "@/lib/coptic-liturgical-engine";
import type { ReadingSlot, Role } from "@/lib/liturgies/books";

export interface ReaderPrefs {
  scale: number;
  coptic: boolean;
  translit: boolean;
  arabic: boolean;
  /** The worshipper's own part; their sections are emphasised and "next" jumps between them. */
  myRole: Exclude<Role, "all"> | null;
}

export const DEFAULT_PREFS: ReaderPrefs = { scale: 1, coptic: true, translit: true, arabic: true, myRole: null };
export const PREFS_KEY = "liturgy-reader:prefs";
export const SCALES = [0.85, 1, 1.15, 1.3, 1.5, 1.75];

export interface ReaderPosition {
  date: string;
  part: number;
  section: string | null;
}
export const positionKey = (kind: string) => `liturgy-reader:position:${kind}`;

export const ROLE_LABEL: Record<Role, string> = {
  priest: "الكاهن",
  deacon: "الشماس",
  people: "الشعب",
  reader: "القارئ",
  all: "الجميع",
};

export const PICKABLE_ROLES: Array<Exclude<Role, "all">> = ["priest", "deacon", "people", "reader"];

export const TUNE_LABEL: Record<LiturgicalTune, string> = {
  annual: "السنوي",
  joyful: "الفرايحي",
  kiahk: "الكيهكي",
  lent: "الصيامي",
  shaanine: "الشعانيني",
  mourning: "الحزايني",
};

export const SLOT_LABEL: Record<ReadingSlot, string> = {
  v_psalm: "مزمور عشية",
  v_gospel: "إنجيل عشية",
  m_psalm: "مزمور باكر",
  m_gospel: "إنجيل باكر",
  pauline: "البولس",
  catholic: "الكاثوليكون",
  acts: "الإبركسيس",
  synaxarium: "السنكسار",
  l_psalm: "مزمور القداس",
  l_gospel: "إنجيل القداس",
};

// lib/saraha.ts — what the pages of the question box share: its looks, the extras packed into its description, and the
// list of sent messages that stays on the sender's own device.
import type { CSSProperties } from "react";

export interface SarahaLink {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  is_active?: boolean;
}
export interface SarahaMessage {
  id: string;
  link_id: string;
  content: string;
  created_at: string;
  is_read: boolean;
  is_archived: boolean;
  reply_text: string | null;
  replied_at: string | null;
  is_public?: boolean;
  sender_name?: string | null;
}
export interface PublicAnswer {
  id: string;
  content: string;
  reply_text: string;
  replied_at: string;
}

// ground, card, ink, accent, ink on the accent, soft ink
const LOOKS = {
  "orthodox-parchment": ["#FAF9F5", "#FFFFFF", "#2B2117", "#7A4A1E", "#FFFFFF", "#5C4A38"],
  "sacred-burgundy": ["#3A000E", "#5A0A1C", "#FBF3E7", "#E9B65A", "#2A0009", "#E6CFC4"],
  "monastery-candle": ["#1C120A", "#2E1E10", "#FBEFD9", "#F2B04A", "#1C120A", "#DCC7A6"],
  "celestial-blue": ["#0A1C33", "#12294A", "#EEF5FF", "#7CC4FF", "#08162A", "#BFD3EC"],
  "ancient-mosaic": ["#1A1814", "#2A2721", "#F6EFDF", "#E0B84C", "#1A1814", "#D3C8B0"],
} as const;
export type SarahaLook = keyof typeof LOOKS;
export const SARAHA_LOOKS = Object.keys(LOOKS) as SarahaLook[];
export const lookColours = (look: SarahaLook) => LOOKS[look];
/** The look as the site's own colour variables: every control inside follows. */
export function lookStyle(look: SarahaLook): CSSProperties {
  const [ground, card, ink, accent, onAccent, soft] = LOOKS[look];
  return {
    "--background": ground, "--foreground": ink, "--card": card, "--card-foreground": ink, "--popover": card, "--popover-foreground": ink,
    "--primary": accent, "--primary-foreground": onAccent, "--liturgical-text-primary": accent, "--muted": ground, "--muted-foreground": soft,
    "--border": `${ink}33`, "--input": `${ink}55`, "--ring": accent, "--success": accent, backgroundColor: ground, color: ink,
  } as CSSProperties;
}

const SPLIT = ":::meta:";
export interface BoxText {
  text: string;
  look: SarahaLook;
  /** Shown after a message is sent; empty: the site's own words. */
  thanks: string;
}
export function readDescription(description: string | null | undefined): BoxText {
  const [text, meta] = (description ?? "").split(SPLIT);
  const box: BoxText = { text: text.trim(), look: "orthodox-parchment", thanks: "" };
  try {
    const { bgTheme, thankYou } = JSON.parse(meta ?? "{}") as { bgTheme?: unknown; thankYou?: unknown };
    if (typeof bgTheme === "string" && Object.hasOwn(LOOKS, bgTheme)) box.look = bgTheme as SarahaLook;
    if (typeof thankYou === "string") box.thanks = thankYou;
  } catch {
    // written by hand: the text alone
  }
  return box;
}
export const packDescription = ({ text, look, thanks }: BoxText): string => `${text.trim().slice(0, 900).replaceAll(SPLIT, " ")}${SPLIT}${JSON.stringify({ bgTheme: look, thankYou: thanks.trim().slice(0, 300) })}`;

/** "اجتماع الشباب" gives nothing usable: a short name in English letters that is free more often than not. */
export const suggestSlug = (title: string): string => {
  const own = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
  return `${own.length >= 3 ? own : "box"}-${crypto.randomUUID().slice(0, 4)}`;
};

/** A message this device sent: its id is the only key to the private answer. */
export interface SentMessage {
  id: string;
  text: string;
  at: number;
}
export const sentKey = (slug: string) => `saraha_sent_${slug}`;
export const MAX_SENT = 30;
/** A random number of this device; the server turns it into another one for every box (see `senderKey` in /api/saraha). */
export function deviceNumber(): string {
  const KEY = "saraha_device";
  try {
    const known = localStorage.getItem(KEY);
    if (known) return known;
    const fresh = crypto.randomUUID();
    localStorage.setItem(KEY, fresh);
    return fresh;
  } catch {
    return crypto.randomUUID();
  }
}

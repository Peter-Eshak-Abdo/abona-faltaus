import kv from "@/lib/kv-store";
import type { AspectRatioType, IconStyleType } from "@/lib/orthodox-prompts";

export interface GeneratedIcon {
  id: string;
  imageUrl: string;
  prompt: string;
  style: IconStyleType;
  styleTitle: string;
  aspectRatio: AspectRatioType;
  theologicalInsight?: string;
  copticInscription?: string;
  createdAt: string;
  isFavorite?: boolean;
}

const KEY = "orthodox_generated_icons_v1";
export const MAX_ICONS = 40;

/** Newest first; over the limit the oldest ones that are not favourites go first. */
export function trimGallery(icons: GeneratedIcon[], max = MAX_ICONS): GeneratedIcon[] {
  const kept = [...icons];
  for (let i = kept.length - 1; i >= 0 && kept.length > max; i--) if (!kept[i].isFavorite) kept.splice(i, 1);
  return kept.slice(0, max);
}

/**
 * The saved icons. They used to live in localStorage, which holds about 5 MB: after two or three pictures nothing
 * more was saved. They are moved to IndexedDB the first time.
 */
export async function loadGallery(): Promise<GeneratedIcon[]> {
  const saved = (await kv.getItem<GeneratedIcon[]>(KEY)) ?? [];
  const old = localStorage.getItem(KEY);
  if (!old) return saved;
  let moved: GeneratedIcon[] = [];
  try {
    const parsed: unknown = JSON.parse(old);
    if (Array.isArray(parsed)) moved = parsed as GeneratedIcon[];
  } catch {
    // corrupt: nothing to move
  }
  const all = trimGallery([...saved, ...moved.filter((m) => !saved.some((s) => s.id === m.id))]);
  await kv.setItem(KEY, all);
  localStorage.removeItem(KEY);
  return all;
}

export const saveGallery = (icons: GeneratedIcon[]) => kv.setItem(KEY, icons);

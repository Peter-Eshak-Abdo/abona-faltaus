// lib/rag-fusion.ts — pure helpers for hybrid (vector + full-text) retrieval over the Orthodox corpus.
import { normalizeArabicSearch } from "./arabic-search";

/** Words that carry no topic (normalized form: ة→ه, ى→ي, أ→ا). */
const STOPWORDS = new Set([
  "في", "من", "الي", "علي", "عن", "مع", "هل", "ما", "ماذا", "لماذا", "كيف", "متي", "اين", "من", "هو", "هي",
  "هم", "انا", "انت", "نحن", "هذا", "هذه", "ذلك", "تلك", "التي", "الذي", "الذين", "او", "ثم", "لكن", "كان",
  "كانت", "يكون", "قال", "اريد", "اعرف", "اشرح", "اشرحلي", "عايز", "ايه", "ازاي", "ليه", "يعني", "بعد", "قبل",
  "كل", "بين", "عند", "لي", "له", "لها", "لنا", "لهم", "ان", "انه", "انها", "قد", "لقد", "لا", "لم", "لن", "ليس",
  "the", "a", "an", "of", "to", "in", "is", "are", "what", "why", "how", "who", "and", "or", "for", "on", "with",
]);

/** Arabic clitics: conjunction/preposition prefix + definite article (والمسيح → مسيح, بالروح → روح). */
function stem(word: string): string {
  let w = word;
  if (w.length > 4 && /^(وال|فال|بال|كال|لل)/.test(w)) w = w.slice(3);
  else if (w.length > 3 && w.startsWith("ال")) w = w.slice(2);
  else if (w.length > 4 && /^[وف]/.test(w) && !STOPWORDS.has(w.slice(1))) w = w.slice(1);
  return w;
}

/**
 * Search terms for the full-text arm: normalized (tashkeel, hamza, taa marbuta), split on anything
 * that is not a letter/digit, clitics stripped, stopwords and 1-letter tokens dropped, de-duplicated,
 * longest (most specific) first. Output is letters/digits only — safe to hand to to_tsquery.
 */
export function ragQueryTerms(query: string, max = 6): string[] {
  const words = normalizeArabicSearch(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .filter((w) => !STOPWORDS.has(w))
    .map(stem)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
  return [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, max);
}

export interface Rankable {
  id?: string;
  content: string;
}

/** Stable identity of a passage (id when the DB gives one, else its first 120 chars). */
function keyOf(doc: Rankable): string {
  return doc.id ?? doc.content.slice(0, 120);
}

/**
 * Reciprocal Rank Fusion: score(d) = Σ 1 / (k + rank_i(d)). Robust to the very different score
 * scales of cosine similarity and ts_rank, and rewards passages both arms agree on.
 */
export function reciprocalRankFusion<T extends Rankable>(lists: T[][], limit: number, k = 60): Array<T & { fusedScore: number }> {
  const scores = new Map<string, { doc: T; score: number }>();
  for (const list of lists) {
    list.forEach((doc, rank) => {
      const key = keyOf(doc);
      const entry = scores.get(key) ?? { doc, score: 0 };
      entry.score += 1 / (k + rank + 1);
      scores.set(key, entry);
    });
  }
  return [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ doc, score }) => ({ ...doc, fusedScore: score }));
}

/** Small LRU with TTL (per serverless instance). */
export class TtlCache<V> {
  private map = new Map<string, { value: V; expires: number }>();
  constructor(private max: number, private ttlMs: number) {}
  get(key: string): V | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expires < Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    this.map.delete(key);
    this.map.set(key, hit); // most recently used last
    return hit.value;
  }
  set(key: string, value: V): void {
    this.map.delete(key);
    this.map.set(key, { value, expires: Date.now() + this.ttlMs });
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value as string);
  }
  clear(): void {
    this.map.clear();
  }
}

/** Resolves to `fallback` when `promise` takes longer than `ms` (the slow work keeps running). */
export function withBudget<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(fallback), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

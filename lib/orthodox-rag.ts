import { AiOutputError, runWithFallback } from "@/lib/ai/model-router";
import { GoogleGenAI } from "@google/genai";
import { supabase } from "@/lib/supabase";
import { errorMessage } from "@/lib/error-message";
import { normalizeArabicSearch } from "@/lib/arabic-search";
import { ragQueryTerms, reciprocalRankFusion, TtlCache, withBudget } from "@/lib/rag-fusion";

/** One source passage in the RAG import JSON files (scripts/import-*-rag*.ts). */
export type RagSourceItem = {
  corpus_category?: string;
  author: string;
  work_title: string;
  reference_location?: string;
  content: string;
  metadata?: Record<string, unknown>;
};

export interface OrthodoxDocument {
  id?: string;
  corpus_category:
    | "patristic_commentary"
    | "early_church_fathers"
    | "liturgy"
    | "dogmatics"
    | "prayers";
  author: string;
  work_title: string;
  reference_location?: string;
  content: string;
  embedding?: number[];
  metadata?: Record<string, unknown>;
  similarity?: number;
}

export interface RAGSearchOptions {
  threshold?: number;
  limit?: number;
  category?: string;
  author?: string;
}

/** @xenova/transformers feature-extraction pipeline (only the call signature used here). */
export type FeatureExtractor = (
  text: string,
  options: { pooling: "mean"; normalize: boolean },
) => Promise<{ data: ArrayLike<number> }>;

let localSearchExtractor: FeatureExtractor | null = null;
async function getLocalSearchExtractor() {
  if (!localSearchExtractor) {
    try {
      const { pipeline } = await import("@xenova/transformers");
      localSearchExtractor = (await pipeline("feature-extraction", "Xenova/all-mpnet-base-v2")) as unknown as FeatureExtractor;
    } catch (e) {
      console.warn("Could not load local Xenova transformer:", errorMessage(e));
    }
  }
  return localSearchExtractor;
}

/**
 * Generate 768-dimension text embedding with cloud & local fallback
 */
const embeddingCache = new TtlCache<number[]>(300, 60 * 60_000);

export async function generateOrthodoxEmbedding(text: string): Promise<number[]> {
  const cacheKey = normalizeArabicSearch(text);
  const cached = embeddingCache.get(cacheKey);
  if (cached) return cached;
  const values = await computeEmbedding(text);
  embeddingCache.set(cacheKey, values);
  return values;
}

async function computeEmbedding(text: string): Promise<number[]> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;

  if (apiKey) {
    const ai = new GoogleGenAI({ apiKey });
    const routed = await runWithFallback(
      "embedding",
      async (model, signal) => {
        const response = await ai.models.embedContent({
          model,
          contents: text,
          config: { outputDimensionality: 768, abortSignal: signal },
        });
        // current SDK: embeddings[]; some models/versions answered with a single `embedding`
        const legacy = response as { embedding?: { values?: number[] } };
        const values = response.embeddings?.[0]?.values || legacy.embedding?.values;
        if (!values || !Array.isArray(values) || values.length !== 768) throw new AiOutputError("invalid");
        return values;
      },
      { budgetMs: 8_000, attemptMs: 4_000 },
    );
    if (routed.ok) return routed.value;
  }

  // Local fallback
  try {
    const extractor = await getLocalSearchExtractor();
    if (extractor) {
      const output = await extractor(text, { pooling: "mean", normalize: true });
      const vec = Array.from(output.data) as number[];
      if (vec && vec.length === 768) {
        return vec;
      }
    }
  } catch (localErr) {
    console.warn("Local search embedding error:", errorMessage(localErr));
  }

  throw new Error("Failed to generate embedding from cloud and local models");
}

/**
 * Retrieve top-k relevant patristic / orthodox corpus citations from Supabase pgvector
 */
export async function searchOrthodoxCorpus(
  query: string,
  options: RAGSearchOptions = {}
): Promise<OrthodoxDocument[]> {
  const { threshold = 0.35, limit = 5, category, author } = options;

  try {
    const queryEmbedding = await generateOrthodoxEmbedding(query);

    // البحث المخصص أولاً بالتصنيف إذا وجد
    let { data, error } = await supabase.rpc("match_orthodox_documents", {
      query_embedding: queryEmbedding,
      match_threshold: threshold,
      match_count: limit,
      filter_category: category || null,
      filter_author: author || null,
    });

    // No match in the category: search all categories. (Not after an error such as a statement timeout: a second
    // query would only double the wait.)
    if (!error && (!data || data.length === 0) && category) {
      const fallbackRes = await supabase.rpc("match_orthodox_documents", {
        query_embedding: queryEmbedding,
        match_threshold: threshold,
        match_count: limit,
        filter_category: null,
        filter_author: author || null,
      });
      if (fallbackRes.data && fallbackRes.data.length > 0) {
        data = fallbackRes.data;
      }
    }

    if (error) {
      console.warn("Supabase RPC match_orthodox_documents error:", error.code, error.message);
      return [];
    }

    return (data as OrthodoxDocument[]) || [];
  } catch (err) {
    console.warn("Orthodox RAG search error:", err);
    return [];
  }
}

// ── hybrid retrieval ──────────────────────────────────────────────────────────────────────────

/** Until this time the lexical RPC is known to be missing (PGRST202) and is skipped. */
let lexicalAvailableUntil = 0;
const LEXICAL_RETRY_MS = 10 * 60_000;

/**
 * Full-text arm: Arabic-normalized prefix search (RPC search_orthodox_documents_text, GIN index —
 * migration 20261214010000). Missing RPC → [] (vector-only), re-checked every 10 minutes.
 */
export async function lexicalSearchOrthodoxCorpus(query: string, options: RAGSearchOptions = {}): Promise<OrthodoxDocument[]> {
  if (Date.now() < lexicalAvailableUntil) return [];
  const terms = ragQueryTerms(query);
  if (terms.length === 0) return [];
  const { data, error } = await supabase.rpc("search_orthodox_documents_text", {
    terms,
    match_count: options.limit ?? 8,
    filter_category: options.category || null,
  });
  if (error) {
    if (error.code === "PGRST202") lexicalAvailableUntil = Date.now() + LEXICAL_RETRY_MS;
    else console.warn("search_orthodox_documents_text error:", error.message);
    return [];
  }
  return (data as OrthodoxDocument[]) ?? [];
}

export interface HybridResult {
  docs: OrthodoxDocument[];
  /** Which arms produced results (for logs / tests). */
  arms: { vector: number; lexical: number };
  cached: boolean;
}

const hybridCache = new TtlCache<HybridResult>(200, 10 * 60_000);

/**
 * Vector + full-text retrieval fused with Reciprocal Rank Fusion. Each arm gets `budgetMs`; a slow or
 * failing arm only removes its own contribution. Results are cached per (normalized query, category).
 */
export async function hybridSearchOrthodoxCorpus(
  query: string,
  options: RAGSearchOptions & { budgetMs?: number } = {},
): Promise<HybridResult> {
  const { limit = 4, budgetMs = 2500 } = options;
  const key = `${options.category ?? ""}|${limit}|${normalizeArabicSearch(query)}`;
  const hit = hybridCache.get(key);
  if (hit) return { ...hit, cached: true };

  const [vector, lexical] = await Promise.all([
    withBudget(searchOrthodoxCorpus(query, { ...options, limit: limit * 2 }), budgetMs, [] as OrthodoxDocument[]),
    withBudget(lexicalSearchOrthodoxCorpus(query, { ...options, limit: limit * 2 }), budgetMs, [] as OrthodoxDocument[]),
  ]);
  const docs = reciprocalRankFusion([vector, lexical], limit);
  const result: HybridResult = { docs, arms: { vector: vector.length, lexical: lexical.length }, cached: false };
  // Do not cache a total miss: it is often a transient timeout.
  if (docs.length > 0) hybridCache.set(key, result);
  return result;
}

/** Compact, header-safe description of the passages the answer may cite. */
export interface ChatSource {
  n: number;
  author: string;
  work: string;
  ref?: string;
  category: string;
}

export function toChatSources(docs: OrthodoxDocument[]): ChatSource[] {
  return docs.map((d, i) => ({
    n: i + 1,
    author: d.author.slice(0, 120),
    work: d.work_title.slice(0, 160),
    ref: d.reference_location?.slice(0, 80) || undefined,
    category: d.corpus_category,
  }));
}

/**
 * Split large Patristic / Liturgical text into chunks preserving semantic context
 */
export function chunkOrthodoxText(
  text: string,
  maxChunkSize: number = 800,
  overlap: number = 100
): string[] {
  const paragraphs = text.split(/\s*\n/);
  const chunks: string[] = [];
  let currentChunk = "";

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) continue;

    if ((currentChunk + "\n\n" + trimmed).length <= maxChunkSize) {
      currentChunk = currentChunk ? `${currentChunk}\n\n${trimmed}` : trimmed;
    } else {
      if (currentChunk) {
        chunks.push(currentChunk);
      }
      // If a single paragraph is longer than maxChunkSize, split by sentences
      if (trimmed.length > maxChunkSize) {
        const sentences = trimmed.split(/([.؟!؛\n]+)/);
        let sentenceChunk = "";
        for (const sentence of sentences) {
          if ((sentenceChunk + sentence).length <= maxChunkSize) {
            sentenceChunk += sentence;
          } else {
            if (sentenceChunk) chunks.push(sentenceChunk.trim());
            sentenceChunk = sentence;
          }
        }
        if (sentenceChunk.trim()) {
          currentChunk = sentenceChunk.trim();
        } else {
          currentChunk = "";
        }
      } else {
        // start new chunk with overlap if available
        const overlapText = currentChunk.slice(-overlap);
        currentChunk = overlapText ? `${overlapText}...\n${trimmed}` : trimmed;
      }
    }
  }

  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
}

/**
 * Strict Orthodox guardrail system prompt with RAG citations injection
 */
export function buildOrthodoxRAGPrompt(
  userQuery: string,
  retrievedDocs: OrthodoxDocument[]
): string {
  const formattedCitations = retrievedDocs.length > 0
    ? retrievedDocs
        .map(
          (doc, i) =>
            `[مرجع ${i + 1}]
المصدر: ${doc.work_title} - ${doc.author} (${doc.reference_location || "عام"})
التصنيف: ${doc.corpus_category}
النص:
${doc.content}`
        )
        .join("\n---\n")
    : "لا توجد مقتطفات مسترجعة مطابقة مباشرة من قاعدة المعرفة للبحث الحالي.";

  return `
[مراجع آبائية وليتورجية مسترجعة بنظام RAG الأرثوذكسي]
${formattedCitations}

[توجيهات الإجابة بالاعتماد على مراجع RAG]
- التزم بنصوص وتفاسير الآباء المذكورة أعلاه أولاً وأخيراً.
- عند الاستشهاد بمقتطف مسترجع اكتب رقمه بعد الجملة هكذا: [مرجع 1]، واذكر المؤلف بوضوح (مثال: بحسب القديس يوحنا ذهبي الفم).
- لا تنسب أي قول أو تفسير لأب أو مرجع غير موجود في المقتطفات أعلاه، ولا تخترع أرقام مراجع أو اقتباسات.
${
    retrievedDocs.length === 0
      ? "- لم يُسترجع أي مقتطف لهذا السؤال: إن لم تكن متأكداً من الإجابة من التعليم الأرثوذكسي المعروف فقل بوضوح: «لم أجد مرجعاً موثقاً في قاعدة المعرفة عن هذا السؤال» وانصح بسؤال أب الاعتراف، بدلاً من التخمين."
      : "- إن لم تُجب المقتطفات عن السؤال فعلاً، فقل ذلك بصراحة ولا تستنتج ما ليس فيها."
  }
- ممنوع منعاً باتاً ذكر أي آراء لاهوتية مخالفة للعقيدة القبطية الأرثوذكسية أو الخروج عن التقليد الآبائي المقدس.
`;
}

import { GoogleGenAI } from "@google/genai";
import { supabase } from "@/lib/supabase";
import { errorMessage } from "@/lib/error-message";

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
export async function generateOrthodoxEmbedding(text: string): Promise<number[]> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;

  if (apiKey) {
    const models = ["gemini-embedding-001", "text-embedding-004", "gemini-embedding-2"];
    for (const modelName of models) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const response = await ai.models.embedContent({
          model: modelName,
          contents: text,
          config: {
            outputDimensionality: 768,
          },
        });

        // current SDK: embeddings[]; some models/versions answered with a single `embedding`
        const legacy = response as { embedding?: { values?: number[] } };
        const values = response.embeddings?.[0]?.values || legacy.embedding?.values;
        if (values && Array.isArray(values) && values.length === 768) {
          return values;
        }
      } catch {
        continue;
      }
    }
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
      console.warn("Supabase RPC match_orthodox_documents error:", error);
      return [];
    }

    return (data as OrthodoxDocument[]) || [];
  } catch (err) {
    console.warn("Orthodox RAG search error:", err);
    return [];
  }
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
- عند الاستشهاد بأي تفسير أو قول، اذكر المرجع والمؤلف بوضوح (مثال: بحسب القديس يوحنا ذهبي الفم، أو بحسب أبونا تادرس يعقوب ملطي).
- ممنوع منعاً باتاً ذكر أي آراء لاهوتية مخالفة للعقيدة القبطية الأرثوذكسية أو الخروج عن التقليد الآبائي المقدس.
`;
}

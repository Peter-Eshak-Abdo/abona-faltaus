-- Migration: 20260827_orthodox_rag_pgvector.sql
-- Description: Sets up pgvector extension, orthodox_documents table, match_orthodox_documents RPC with vector search and metadata filtering.

-- 1. Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Create orthodox_documents table
CREATE TABLE IF NOT EXISTS public.orthodox_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  corpus_category TEXT NOT NULL, -- 'patristic_commentary', 'early_church_fathers', 'liturgy', 'dogmatics', 'prayers'
  author TEXT NOT NULL, -- e.g. 'Father Tadros Yacoub Malaty', 'Father Antonios Fikry', 'St. Athanasius', 'Pope Shenouda III'
  work_title TEXT NOT NULL, -- e.g. 'تفسير إنجيل يوحنا', 'تجسد الكلمة', 'القداس الباسيلي'
  reference_location TEXT, -- e.g. 'يوحنا 1: 1-5' or 'الباب الثالث'
  content TEXT NOT NULL,
  embedding vector(768), -- Gemini text-embedding-004 standard dimension (768)
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Indexes for fast query and vector search (IVFFlat or HNSW)
CREATE INDEX IF NOT EXISTS orthodox_docs_corpus_cat_idx ON public.orthodox_documents(corpus_category);
CREATE INDEX IF NOT EXISTS orthodox_docs_author_idx ON public.orthodox_documents(author);

-- Vector HNSW index on cosine distance
CREATE INDEX IF NOT EXISTS orthodox_docs_embedding_hnsw_idx 
ON public.orthodox_documents 
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

-- 4. Match documents RPC with similarity search & category/author filtering
CREATE OR REPLACE FUNCTION public.match_orthodox_documents(
  query_embedding vector(768),
  match_threshold float DEFAULT 0.45,
  match_count int DEFAULT 5,
  filter_category text DEFAULT NULL,
  filter_author text DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  corpus_category TEXT,
  author TEXT,
  work_title TEXT,
  reference_location TEXT,
  content TEXT,
  metadata JSONB,
  similarity float
)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
  RETURN QUERY
  SELECT
    od.id,
    od.corpus_category,
    od.author,
    od.work_title,
    od.reference_location,
    od.content,
    od.metadata,
    1 - (od.embedding <=> query_embedding) AS similarity
  FROM public.orthodox_documents od
  WHERE
    (filter_category IS NULL OR od.corpus_category = filter_category)
    AND (filter_author IS NULL OR od.author ILIKE '%' || filter_author || '%')
    AND (1 - (od.embedding <=> query_embedding)) >= match_threshold
  ORDER BY od.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

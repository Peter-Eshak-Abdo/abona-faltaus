-- Migration: 20261212_orthodox_rag_fast_match.sql
-- Description: makes match_orthodox_documents fast enough for the chat.
--
-- The previous version filtered every row by `1 - (embedding <=> q) >= threshold` inside a plpgsql function,
-- which keeps Postgres from using the HNSW index: in production the call hit the statement timeout (~4 s), the
-- chat got no patristic context and waited ~8 s for nothing (the app also retried without the category).
-- Now the index picks the nearest candidates first (ORDER BY distance LIMIT), and the threshold is applied to
-- those few rows. Same signature, so existing grants and callers are unchanged. Idempotent.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE INDEX IF NOT EXISTS orthodox_docs_embedding_hnsw_idx
  ON public.orthodox_documents
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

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
LANGUAGE sql
STABLE
SET hnsw.ef_search = 100
AS $$
  SELECT candidates.*
  FROM (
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
    WHERE (filter_category IS NULL OR od.corpus_category = filter_category)
      AND (filter_author IS NULL OR od.author ILIKE '%' || filter_author || '%')
    ORDER BY od.embedding <=> query_embedding
    LIMIT GREATEST(match_count, 1) * 4
  ) AS candidates
  WHERE candidates.similarity >= match_threshold
  ORDER BY candidates.similarity DESC
  LIMIT match_count;
$$;

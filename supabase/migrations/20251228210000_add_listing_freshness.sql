-- Add freshness tracking columns to listings table
ALTER TABLE public.listings
ADD COLUMN IF NOT EXISTS is_live BOOLEAN DEFAULT TRUE,
ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMPTZ DEFAULT NOW();

-- Update existing listings to be marked as live
UPDATE public.listings SET is_live = TRUE, last_checked_at = NOW() WHERE is_live IS NULL;

-- Update match_listings function to filter by is_live and return last_checked_at
CREATE OR REPLACE FUNCTION match_listings (
  query_embedding vector(1536),
  match_threshold FLOAT,
  match_count INT,
  min_price INT DEFAULT NULL,
  max_price INT DEFAULT NULL
)
RETURNS TABLE (
  id TEXT,
  title TEXT,
  price INTEGER,
  location TEXT,
  summary TEXT,
  json_data JSONB,
  images JSONB,
  similarity FLOAT,
  last_checked_at TIMESTAMPTZ
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    l.id,
    l.title,
    l.price,
    l.location,
    l.summary,
    l.json_data,
    l.images,
    1 - (l.embedding <=> query_embedding) AS similarity,
    l.last_checked_at
  FROM public.listings l
  WHERE 1 - (l.embedding <=> query_embedding) > match_threshold
  AND (min_price IS NULL OR l.price >= min_price)
  AND (max_price IS NULL OR l.price <= max_price)
  AND l.is_live = TRUE
  ORDER BY l.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

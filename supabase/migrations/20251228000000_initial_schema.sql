-- ============================================
-- EXTENSIONS
-- ============================================
CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================
-- LISTINGS (scraped properties with embeddings)
-- ============================================
CREATE TABLE public.listings (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  price INTEGER,
  location TEXT,
  summary TEXT,
  json_data JSONB,
  images JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  embedding vector(1536),
  is_live BOOLEAN DEFAULT TRUE,
  last_checked_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_listings_embedding ON public.listings USING hnsw (embedding vector_cosine_ops);

-- Similarity search function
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
  AND l.is_live = TRUE
  AND (min_price IS NULL OR l.price >= min_price)
  AND (max_price IS NULL OR l.price <= max_price)
  ORDER BY l.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- ============================================
-- PROFILES (auto-created on user signup)
-- ============================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================
-- USER_LISTINGS (likes/dislikes with cached data)
-- ============================================
CREATE TABLE public.user_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL,
  feedback_type TEXT NOT NULL CHECK (feedback_type IN ('like', 'dislike')),
  listing_data JSONB,
  dislike_reason TEXT,
  search_session_id UUID,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, property_id)
);

CREATE INDEX idx_user_listings_user_id ON public.user_listings(user_id);
CREATE INDEX idx_user_listings_user_type ON public.user_listings(user_id, feedback_type);
CREATE INDEX idx_user_listings_created_at ON public.user_listings(created_at DESC);

ALTER TABLE public.user_listings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own listings"
  ON public.user_listings FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own listings"
  ON public.user_listings FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own listings"
  ON public.user_listings FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own listings"
  ON public.user_listings FOR DELETE USING (auth.uid() = user_id);

-- ============================================
-- USER_JOURNEY_STATE (onboarding tracking)
-- ============================================
CREATE TABLE public.user_journey_state (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  has_chatted BOOLEAN NOT NULL DEFAULT FALSE,
  has_given_feedback BOOLEAN NOT NULL DEFAULT FALSE,
  has_setup_alerts BOOLEAN NOT NULL DEFAULT FALSE,
  feedback_count INTEGER NOT NULL DEFAULT 0,
  last_browse_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.user_journey_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own journey state"
  ON public.user_journey_state FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own journey state"
  ON public.user_journey_state FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own journey state"
  ON public.user_journey_state FOR UPDATE USING (auth.uid() = user_id);

-- Trigger to update feedback_count when feedback is added
CREATE OR REPLACE FUNCTION update_journey_feedback_count()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_journey_state (user_id, feedback_count, has_given_feedback)
  VALUES (NEW.user_id, 1, TRUE)
  ON CONFLICT (user_id) DO UPDATE
  SET
    feedback_count = user_journey_state.feedback_count + 1,
    has_given_feedback = TRUE,
    updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trigger_update_journey_feedback
  AFTER INSERT ON public.user_listings
  FOR EACH ROW EXECUTE FUNCTION update_journey_feedback_count();

-- ============================================
-- EMAIL_ALERTS (scheduled notifications)
-- ============================================
CREATE TABLE public.email_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  search_criteria JSONB,
  last_sent_at TIMESTAMPTZ,
  sent_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX idx_email_alerts_user_id ON public.email_alerts(user_id);
CREATE INDEX idx_email_alerts_queue ON public.email_alerts(last_sent_at ASC NULLS FIRST)
  WHERE enabled = TRUE;

ALTER TABLE public.email_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own email alerts"
  ON public.email_alerts FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own email alerts"
  ON public.email_alerts FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own email alerts"
  ON public.email_alerts FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own email alerts"
  ON public.email_alerts FOR DELETE USING (auth.uid() = user_id);

-- ============================================
-- CHAT_MESSAGES (persisted conversation history)
-- ============================================
CREATE TABLE public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_chat_messages_user_id ON public.chat_messages(user_id);
CREATE INDEX idx_chat_messages_created_at ON public.chat_messages(user_id, created_at ASC);

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own messages"
  ON public.chat_messages FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own messages"
  ON public.chat_messages FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own messages"
  ON public.chat_messages FOR DELETE USING (auth.uid() = user_id);

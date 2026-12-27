-- Section 2: High-Impact Product Features
-- Video creation & carousels, scheduled publishing, co-author invites, duet/stitch/remix,
-- 24h stories, live rooms & audio spaces, richer messaging & locked DM media,
-- PPV posts, paid 1:1 sessions, verification requests, AI threads, streaks & quest coin claims, feed feedback.

-- 1. Posts & Uploads extensions
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS media_urls JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS cover_url TEXT,
  ADD COLUMN IF NOT EXISTS trim_start NUMERIC,
  ADD COLUMN IF NOT EXISTS trim_end NUMERIC,
  ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS remix_of UUID REFERENCES public.posts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS remix_type TEXT CHECK (remix_type IN ('duet', 'stitch', 'remix')),
  ADD COLUMN IF NOT EXISTS ppv_price_coins INTEGER DEFAULT 0 CHECK (ppv_price_coins >= 0),
  ADD COLUMN IF NOT EXISTS co_author_status TEXT DEFAULT 'accepted' CHECK (co_author_status IN ('pending', 'accepted', 'declined'));

ALTER TABLE public.uploads
  ADD COLUMN IF NOT EXISTS media_urls JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS cover_url TEXT,
  ADD COLUMN IF NOT EXISTS trim_start NUMERIC,
  ADD COLUMN IF NOT EXISTS trim_end NUMERIC,
  ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS remix_of UUID,
  ADD COLUMN IF NOT EXISTS remix_type TEXT,
  ADD COLUMN IF NOT EXISTS ppv_price_coins INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS co_author_status TEXT DEFAULT 'pending';

-- 2. Profiles extensions (paid 1:1 sessions + streaks)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS paid_call_price_coins INTEGER DEFAULT 0 CHECK (paid_call_price_coins >= 0),
  ADD COLUMN IF NOT EXISTS paid_call_rate_per_min INTEGER DEFAULT 0 CHECK (paid_call_rate_per_min >= 0),
  ADD COLUMN IF NOT EXISTS streak_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_active_date DATE;

-- 3. 24-Hour Stories
CREATE TABLE IF NOT EXISTS public.stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_url TEXT NOT NULL,
  media_type TEXT NOT NULL DEFAULT 'image' CHECK (media_type IN ('image', 'video')),
  caption TEXT,
  background_color TEXT,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '24 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.story_views (
  story_id UUID NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  viewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, viewer_id)
);

CREATE TABLE IF NOT EXISTS public.story_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id UUID NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stories_expires_at ON public.stories(expires_at DESC);

-- 4. Live Rooms & Audio Spaces
CREATE TABLE IF NOT EXISTS public.live_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'video' CHECK (mode IN ('video', 'audio')),
  category TEXT DEFAULT 'General',
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'ended')),
  daily_room_name TEXT,
  daily_room_url TEXT,
  viewer_count INTEGER NOT NULL DEFAULT 1,
  total_gifts_coins INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.live_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.live_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  gift_coins INTEGER DEFAULT 0,
  gift_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.live_cohost_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.live_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (room_id, user_id)
);

-- 5. Richer Messages & Locked DM Media & Call Logs
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS forwarded_from_id UUID REFERENCES public.messages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS file_size INTEGER,
  ADD COLUMN IF NOT EXISTS ppv_price_coins INTEGER DEFAULT 0 CHECK (ppv_price_coins >= 0),
  ADD COLUMN IF NOT EXISTS is_call_log BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS call_meta JSONB;

-- 6. Pay-Per-View Unlocks (Posts & DM Media)
CREATE TABLE IF NOT EXISTS public.post_unlocks (
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  coins_paid INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.message_unlocks (
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  coins_paid INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

-- 7. Creator Verification Requests
CREATE TABLE IF NOT EXISTS public.verification_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Creator',
  portfolio_url TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_note TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Multi-Thread AI Conversations
CREATE TABLE IF NOT EXISTS public.ai_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New Creator Chat',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_messages
  ADD COLUMN IF NOT EXISTS thread_id UUID REFERENCES public.ai_threads(id) ON DELETE CASCADE;

-- 9. Daily Quest Coin Claims
CREATE TABLE IF NOT EXISTS public.quest_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  quest_id TEXT NOT NULL,
  claim_date DATE NOT NULL DEFAULT CURRENT_DATE,
  coins_awarded INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, quest_id, claim_date)
);

-- 10. Feed Personalization & Not Interested Feedback
CREATE TABLE IF NOT EXISTS public.user_feed_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id UUID REFERENCES public.posts(id) ON DELETE CASCADE,
  creator_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  feedback_type TEXT NOT NULL CHECK (feedback_type IN ('not_interested', 'watch_complete')),
  watch_ratio NUMERIC,
  tags JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. Payout tracking columns on withdrawal_requests
ALTER TABLE public.withdrawal_requests
  ADD COLUMN IF NOT EXISTS provider TEXT,
  ADD COLUMN IF NOT EXISTS provider_reference TEXT,
  ADD COLUMN IF NOT EXISTS bank_code TEXT,
  ADD COLUMN IF NOT EXISTS account_number TEXT,
  ADD COLUMN IF NOT EXISTS account_name TEXT,
  ADD COLUMN IF NOT EXISTS processed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS processed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 12. RLS Policies
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.story_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.story_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_cohost_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quest_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_feed_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stories_select_all" ON public.stories;
CREATE POLICY "stories_select_all" ON public.stories FOR SELECT USING (expires_at > now() OR auth.uid() = user_id);
DROP POLICY IF EXISTS "stories_insert_own" ON public.stories;
CREATE POLICY "stories_insert_own" ON public.stories FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "stories_delete_own" ON public.stories;
CREATE POLICY "stories_delete_own" ON public.stories FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "story_views_select" ON public.story_views;
CREATE POLICY "story_views_select" ON public.story_views FOR SELECT USING (auth.uid() = viewer_id OR EXISTS (SELECT 1 FROM public.stories s WHERE s.id = story_id AND s.user_id = auth.uid()));
DROP POLICY IF EXISTS "story_views_insert" ON public.story_views;
CREATE POLICY "story_views_insert" ON public.story_views FOR INSERT WITH CHECK (auth.uid() = viewer_id);

DROP POLICY IF EXISTS "story_reactions_all" ON public.story_reactions;
CREATE POLICY "story_reactions_all" ON public.story_reactions FOR ALL USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM public.stories s WHERE s.id = story_id AND s.user_id = auth.uid())) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "live_rooms_select" ON public.live_rooms;
CREATE POLICY "live_rooms_select" ON public.live_rooms FOR SELECT USING (true);
DROP POLICY IF EXISTS "live_rooms_modify_host" ON public.live_rooms;
CREATE POLICY "live_rooms_modify_host" ON public.live_rooms FOR ALL USING (auth.uid() = host_id) WITH CHECK (auth.uid() = host_id);

DROP POLICY IF EXISTS "live_messages_select" ON public.live_messages;
CREATE POLICY "live_messages_select" ON public.live_messages FOR SELECT USING (true);
DROP POLICY IF EXISTS "live_messages_insert" ON public.live_messages;
CREATE POLICY "live_messages_insert" ON public.live_messages FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "live_cohost_select" ON public.live_cohost_requests;
CREATE POLICY "live_cohost_select" ON public.live_cohost_requests FOR SELECT USING (true);
DROP POLICY IF EXISTS "live_cohost_insert" ON public.live_cohost_requests;
CREATE POLICY "live_cohost_insert" ON public.live_cohost_requests FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "live_cohost_update_host" ON public.live_cohost_requests;
CREATE POLICY "live_cohost_update_host" ON public.live_cohost_requests FOR UPDATE USING (EXISTS (SELECT 1 FROM public.live_rooms r WHERE r.id = room_id AND r.host_id = auth.uid()));

DROP POLICY IF EXISTS "post_unlocks_own" ON public.post_unlocks;
CREATE POLICY "post_unlocks_own" ON public.post_unlocks FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "message_unlocks_own" ON public.message_unlocks;
CREATE POLICY "message_unlocks_own" ON public.message_unlocks FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "verification_own_or_admin" ON public.verification_requests;
CREATE POLICY "verification_own_or_admin" ON public.verification_requests FOR SELECT USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true));
DROP POLICY IF EXISTS "verification_insert_own" ON public.verification_requests;
CREATE POLICY "verification_insert_own" ON public.verification_requests FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "ai_threads_own" ON public.ai_threads;
CREATE POLICY "ai_threads_own" ON public.ai_threads FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "quest_claims_own" ON public.quest_claims;
CREATE POLICY "quest_claims_own" ON public.quest_claims FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "feed_feedback_own" ON public.user_feed_feedback;
CREATE POLICY "feed_feedback_own" ON public.user_feed_feedback FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 13. Transactional RPCs for PPV unlocks, Quest coin claims, Verification review, and Paid 1:1 Call booking

CREATE OR REPLACE FUNCTION public.unlock_ppv_post(p_post_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_post RECORD;
  v_balance INTEGER;
  v_creator_share INTEGER;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT id, user_id, COALESCE(ppv_price_coins, 0) AS price INTO v_post FROM public.posts WHERE id = p_post_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Post not found'; END IF;
  IF v_post.user_id = v_uid OR v_post.price <= 0 THEN
    RETURN jsonb_build_object('unlocked', true, 'coins_paid', 0);
  END IF;
  IF EXISTS (SELECT 1 FROM public.post_unlocks WHERE post_id = p_post_id AND user_id = v_uid) THEN
    RETURN jsonb_build_object('unlocked', true, 'coins_paid', 0);
  END IF;

  SELECT COALESCE(coin_balance, 0) INTO v_balance FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF v_balance < v_post.price THEN RAISE EXCEPTION 'Insufficient coins'; END IF;

  v_creator_share := FLOOR(v_post.price * 0.8);
  UPDATE public.profiles SET coin_balance = coin_balance - v_post.price WHERE id = v_uid;
  UPDATE public.profiles SET gift_coin_balance = COALESCE(gift_coin_balance, 0) + v_creator_share WHERE id = v_post.user_id;

  INSERT INTO public.post_unlocks (post_id, user_id, coins_paid) VALUES (p_post_id, v_uid, v_post.price);
  RETURN jsonb_build_object('unlocked', true, 'coins_paid', v_post.price, 'creator_share', v_creator_share);
END;
$$;

CREATE OR REPLACE FUNCTION public.unlock_ppv_message(p_message_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_msg RECORD;
  v_balance INTEGER;
  v_creator_share INTEGER;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT id, sender_id, COALESCE(ppv_price_coins, 0) AS price INTO v_msg FROM public.messages WHERE id = p_message_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Message not found'; END IF;
  IF v_msg.sender_id = v_uid OR v_msg.price <= 0 THEN
    RETURN jsonb_build_object('unlocked', true, 'coins_paid', 0);
  END IF;
  IF EXISTS (SELECT 1 FROM public.message_unlocks WHERE message_id = p_message_id AND user_id = v_uid) THEN
    RETURN jsonb_build_object('unlocked', true, 'coins_paid', 0);
  END IF;

  SELECT COALESCE(coin_balance, 0) INTO v_balance FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF v_balance < v_msg.price THEN RAISE EXCEPTION 'Insufficient coins'; END IF;

  v_creator_share := FLOOR(v_msg.price * 0.8);
  UPDATE public.profiles SET coin_balance = coin_balance - v_msg.price WHERE id = v_uid;
  UPDATE public.profiles SET gift_coin_balance = COALESCE(gift_coin_balance, 0) + v_creator_share WHERE id = v_msg.sender_id;

  INSERT INTO public.message_unlocks (message_id, user_id, coins_paid) VALUES (p_message_id, v_uid, v_msg.price);
  RETURN jsonb_build_object('unlocked', true, 'coins_paid', v_msg.price, 'creator_share', v_creator_share);
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_quest_reward(p_quest_id TEXT, p_coins INTEGER DEFAULT 15)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_safe_coins INTEGER := LEAST(GREATEST(COALESCE(p_coins, 10), 1), 100);
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  INSERT INTO public.quest_claims (user_id, quest_id, claim_date, coins_awarded)
  VALUES (v_uid, p_quest_id, CURRENT_DATE, v_safe_coins);

  UPDATE public.profiles
  SET coin_balance = COALESCE(coin_balance, 0) + v_safe_coins
  WHERE id = v_uid;

  RETURN jsonb_build_object('claimed', true, 'coins_awarded', v_safe_coins);
END;
$$;

CREATE OR REPLACE FUNCTION public.review_verification_request(p_request_id UUID, p_status TEXT, p_note TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_admin BOOLEAN;
  v_req RECORD;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT COALESCE(is_admin, false) INTO v_is_admin FROM public.profiles WHERE id = v_uid;
  IF NOT v_is_admin THEN RAISE EXCEPTION 'Admin privileges required'; END IF;
  IF p_status NOT IN ('approved', 'rejected') THEN RAISE EXCEPTION 'Invalid status'; END IF;

  UPDATE public.verification_requests
  SET status = p_status, reviewer_id = v_uid, reviewer_note = p_note, reviewed_at = now()
  WHERE id = p_request_id
  RETURNING * INTO v_req;

  IF NOT FOUND THEN RAISE EXCEPTION 'Verification request not found'; END IF;

  IF p_status = 'approved' THEN
    UPDATE public.profiles SET is_verified = true WHERE id = v_req.user_id;
  END IF;

  RETURN jsonb_build_object('id', v_req.id, 'status', v_req.status, 'user_id', v_req.user_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.book_paid_call_session(p_creator_id UUID, p_coins INTEGER, p_call_type TEXT DEFAULT 'video')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_balance INTEGER;
  v_creator_share INTEGER;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF p_creator_id = v_uid THEN RAISE EXCEPTION 'Cannot book a paid call with yourself'; END IF;
  IF p_coins <= 0 THEN RAISE EXCEPTION 'Invalid coin amount'; END IF;

  SELECT COALESCE(coin_balance, 0) INTO v_balance FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF v_balance < p_coins THEN RAISE EXCEPTION 'Insufficient coins'; END IF;

  v_creator_share := FLOOR(p_coins * 0.8);
  UPDATE public.profiles SET coin_balance = coin_balance - p_coins WHERE id = v_uid;
  UPDATE public.profiles SET gift_coin_balance = COALESCE(gift_coin_balance, 0) + v_creator_share WHERE id = p_creator_id;

  RETURN jsonb_build_object('booked', true, 'coins_paid', p_coins, 'creator_share', v_creator_share, 'call_type', p_call_type);
END;
$$;

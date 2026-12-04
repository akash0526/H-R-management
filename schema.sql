-- ============================================================================
-- Nepal Hospitality Social Discovery App — PostgreSQL + PostGIS Schema
-- Run this in your Supabase SQL Editor
-- ============================================================================

-- 1. Enable PostGIS for fast "Near Me" & bounding-box location queries
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. User Profiles (extends Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'consumer' CHECK (role IN ('consumer', 'business')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Places (Hotels, Cafes, Restaurants, Homestays, Bars)
CREATE TABLE IF NOT EXISTS public.places (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL, -- Nullable for seeded/unclaimed places
  is_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN ('hotel', 'homestay', 'cafe', 'restaurant', 'bar', 'street_food')
  ),
  description TEXT,
  city TEXT NOT NULL,          -- e.g., 'Pokhara', 'Kathmandu', 'Butwal'
  neighborhood TEXT,           -- e.g., 'Lakeside', 'Thamel', 'Jhamsikhel'
  address TEXT,
  location GEOGRAPHY(Point, 4326) NOT NULL, -- (longitude, latitude)
  price_tier TEXT DEFAULT 'mid' CHECK (price_tier IN ('budget', 'mid', 'luxury')),
  tags TEXT[] NOT NULL DEFAULT '{}', -- e.g., {'fast_wifi', 'power_backup', 'mountain_view', 'veg_vegan'}
  whatsapp TEXT,
  phone TEXT,
  cover_image_url TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Spatial index for fast "Near Me" queries & GIN index for tag filtering
CREATE INDEX IF NOT EXISTS idx_places_location ON public.places USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_places_tags ON public.places USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_places_city ON public.places (city);

-- 4. Posts (Real-time updates, specials, events, vibe tours)
CREATE TABLE IF NOT EXISTS public.posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id UUID NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_type TEXT NOT NULL DEFAULT 'update' CHECK (
    post_type IN ('update', 'special', 'event', 'vibe')
  ),
  caption TEXT NOT NULL,
  media_urls TEXT[] NOT NULL DEFAULT '{}',
  event_date TIMESTAMPTZ,      -- Optional: for live music / events
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_posts_place_id ON public.posts (place_id, created_at DESC);

-- 5. Saved Lists (Curated Trip Boards)
CREATE TABLE IF NOT EXISTS public.saved_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,         -- e.g., 'Pokhara 3-Day Food Trail'
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.saved_list_items (
  list_id UUID NOT NULL REFERENCES public.saved_lists(id) ON DELETE CASCADE,
  place_id UUID NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (list_id, place_id)
);

-- 5B. Claim Requests (for verifying genuine business owners)
CREATE TABLE IF NOT EXISTS public.claim_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id UUID NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'owner',
  phone TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (place_id, user_id)
);

-- 5C. Place Reports (for flagging closed places or wrong map pins)
CREATE TABLE IF NOT EXISTS public.place_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id UUID NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. PostGIS RPC Function: Find Places Near a Coordinate
CREATE OR REPLACE FUNCTION public.get_nearby_places(
  user_lat DOUBLE PRECISION,
  user_lng DOUBLE PRECISION,
  radius_meters INTEGER DEFAULT 5000,
  filter_category TEXT DEFAULT NULL,
  filter_tags TEXT[] DEFAULT NULL,
  page_limit INTEGER DEFAULT 20,
  page_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  slug TEXT,
  category TEXT,
  description TEXT,
  city TEXT,
  neighborhood TEXT,
  price_tier TEXT,
  tags TEXT[],
  whatsapp TEXT,
  phone TEXT,
  cover_image_url TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  distance_meters DOUBLE PRECISION
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    p.id,
    p.name,
    p.slug,
    p.category,
    p.description,
    p.city,
    p.neighborhood,
    p.price_tier,
    p.tags,
    p.whatsapp,
    p.phone,
    p.cover_image_url,
    ST_Y(p.location::geometry) AS lat,
    ST_X(p.location::geometry) AS lng,
    ST_Distance(
      p.location,
      ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography
    ) AS distance_meters
  FROM public.places p
  WHERE
    ST_DWithin(
      p.location,
      ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography,
      radius_meters
    )
    AND (filter_category IS NULL OR p.category = filter_category)
    AND (filter_tags IS NULL OR p.tags @> filter_tags)
  ORDER BY distance_meters ASC
  LIMIT 50;
$$;

-- 7. Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claim_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_reports ENABLE ROW LEVEL SECURITY;

-- Public read access. Direct client writes are denied by default.
CREATE POLICY "Public profiles are viewable by everyone" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Places are viewable by everyone" ON public.places FOR SELECT USING (true);
CREATE POLICY "Posts are viewable by everyone" ON public.posts FOR SELECT USING (true);
CREATE POLICY "Public lists are viewable by everyone" ON public.saved_lists FOR SELECT USING (is_public = true OR auth.uid() = user_id);

-- For an existing Supabase project matching schema.sql. Review and test on a
-- backup/staging database first. This does not change existing public boards.
BEGIN;

-- Provision profiles for new users; backfill existing users without overwriting profiles.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.profiles (id) VALUES (NEW.id) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
INSERT INTO public.profiles (id) SELECT id FROM auth.users ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.saved_lists ALTER COLUMN is_public SET DEFAULT false;
ALTER TABLE public.claim_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_reports ENABLE ROW LEVEL SECURITY;

-- Direct writes are denied; the service backend must authorize its own writes.
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Owners can insert places" ON public.places;
DROP POLICY IF EXISTS "Owners can update own places" ON public.places;
DROP POLICY IF EXISTS "Owners can insert posts" ON public.posts;
DROP POLICY IF EXISTS "Users can manage own lists" ON public.saved_lists;
DROP POLICY IF EXISTS "List items are viewable if list is viewable" ON public.saved_list_items;
CREATE POLICY "List items are viewable if list is viewable" ON public.saved_list_items
FOR SELECT USING (EXISTS (
  SELECT 1 FROM public.saved_lists l
  WHERE l.id = saved_list_items.list_id AND (l.is_public OR l.user_id = auth.uid())
));

CREATE OR REPLACE FUNCTION public.approve_claim(claim_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  target_place_id uuid;
  selected_claim public.claim_requests%ROWTYPE;
  selected_place public.places%ROWTYPE;
BEGIN
  SELECT c.place_id INTO target_place_id FROM public.claim_requests c WHERE c.id = claim_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
  SELECT * INTO selected_place FROM public.places p WHERE p.id = target_place_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
  SELECT * INTO selected_claim FROM public.claim_requests c WHERE c.id = claim_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
  IF selected_claim.status <> 'pending' OR selected_place.is_claimed OR selected_place.owner_id IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'conflict');
  END IF;
  UPDATE public.places SET owner_id = selected_claim.user_id, is_claimed = true,
    is_verified = true, updated_at = now() WHERE id = target_place_id RETURNING * INTO selected_place;
  UPDATE public.claim_requests SET status = 'approved' WHERE id = claim_id;
  RETURN jsonb_build_object('place', to_jsonb(selected_place));
END;
$$;
REVOKE ALL ON FUNCTION public.approve_claim(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_claim(uuid) TO service_role;
COMMIT;


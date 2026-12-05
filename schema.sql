-- ============================================================================
-- Nepal Hospitality Social Discovery App (YatraPulse) — PostgreSQL + PostGIS Schema
-- Run this in your Supabase SQL Editor for a fresh project.
-- For existing databases, apply migrations/001_* and migrations/002_* instead.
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

-- 3. Places (Hotels, Cafes, Restaurants, Homestays, Bars, Street Food)
CREATE TABLE IF NOT EXISTS public.places (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_source_id TEXT,
  owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL, -- Nullable for seeded/unclaimed places
  is_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN ('hotel', 'homestay', 'cafe', 'restaurant', 'bar', 'street_food')
  ),
  description TEXT,
  province TEXT,               -- e.g., 'Koshi', 'Madhesh', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim'
  district TEXT,               -- Official 77-district name, e.g., 'Rupandehi', 'Kaski', 'Ilam', 'Mugu'
  city TEXT NOT NULL,          -- e.g., 'Pokhara', 'Kathmandu', 'Butwal', 'Janakpur'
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

-- Spatial, tag, regional, and external source indexes
CREATE INDEX IF NOT EXISTS idx_places_location ON public.places USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_places_tags ON public.places USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_places_province ON public.places (province);
CREATE INDEX IF NOT EXISTS idx_places_district ON public.places (district);
CREATE INDEX IF NOT EXISTS idx_places_city ON public.places (city);
CREATE UNIQUE INDEX IF NOT EXISTS idx_places_external_source_id
  ON public.places (external_source_id)
  WHERE external_source_id IS NOT NULL;

-- 4. Posts (Updates, specials, events, vibe tours)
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
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON public.posts (created_at DESC);

-- 5. Saved Lists (Curated Trip Boards — private by default)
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
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'manager')),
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

-- 6. PostGIS RPC Functions

-- 6A. Nearby / Regional Places with bounded pagination, province/district/search filters
DROP FUNCTION IF EXISTS public.get_nearby_places(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[]);
DROP FUNCTION IF EXISTS public.get_nearby_places(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.get_nearby_places(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], TEXT, TEXT, TEXT, INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION public.get_nearby_places(
  user_lat DOUBLE PRECISION,
  user_lng DOUBLE PRECISION,
  radius_meters INTEGER DEFAULT NULL,
  filter_category TEXT DEFAULT NULL,
  filter_tags TEXT[] DEFAULT NULL,
  filter_province TEXT DEFAULT NULL,
  filter_district TEXT DEFAULT NULL,
  search_query TEXT DEFAULT NULL,
  page_limit INTEGER DEFAULT 20,
  page_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  owner_id UUID,
  is_claimed BOOLEAN,
  is_verified BOOLEAN,
  name TEXT,
  slug TEXT,
  category TEXT,
  description TEXT,
  province TEXT,
  district TEXT,
  city TEXT,
  neighborhood TEXT,
  address TEXT,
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
SET search_path = public, extensions
AS $$
  SELECT
    p.id,
    p.owner_id,
    p.is_claimed,
    p.is_verified,
    p.name,
    p.slug,
    p.category,
    p.description,
    p.province,
    p.district,
    p.city,
    p.neighborhood,
    p.address,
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
    (
      radius_meters IS NULL
      OR radius_meters <= 0
      OR ST_DWithin(
        p.location,
        ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography,
        LEAST(GREATEST(radius_meters, 50), 100000)
      )
    )
    AND (filter_category IS NULL OR p.category = filter_category)
    AND (filter_tags IS NULL OR p.tags @> filter_tags)
    AND (filter_province IS NULL OR LOWER(p.province) = LOWER(filter_province))
    AND (filter_district IS NULL OR LOWER(p.district) = LOWER(filter_district))
    AND (
      search_query IS NULL
      OR TRIM(search_query) = ''
      OR p.name ILIKE '%' || TRIM(search_query) || '%'
      OR p.city ILIKE '%' || TRIM(search_query) || '%'
      OR COALESCE(p.neighborhood, '') ILIKE '%' || TRIM(search_query) || '%'
      OR COALESCE(p.district, '') ILIKE '%' || TRIM(search_query) || '%'
      OR COALESCE(p.province, '') ILIKE '%' || TRIM(search_query) || '%'
    )
  ORDER BY distance_meters ASC, p.id ASC
  LIMIT LEAST(GREATEST(COALESCE(page_limit, 20), 1), 100)
  OFFSET GREATEST(COALESCE(page_offset, 0), 0);
$$;

-- 6B. Single Place by Slug with decoded lat/lng & province/district
DROP FUNCTION IF EXISTS public.get_place_by_slug(TEXT);

CREATE OR REPLACE FUNCTION public.get_place_by_slug(target_slug TEXT)
RETURNS TABLE (
  id UUID,
  owner_id UUID,
  is_claimed BOOLEAN,
  is_verified BOOLEAN,
  name TEXT,
  slug TEXT,
  category TEXT,
  description TEXT,
  province TEXT,
  district TEXT,
  city TEXT,
  neighborhood TEXT,
  address TEXT,
  price_tier TEXT,
  tags TEXT[],
  whatsapp TEXT,
  phone TEXT,
  cover_image_url TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SET search_path = public, extensions
AS $$
  SELECT
    p.id,
    p.owner_id,
    p.is_claimed,
    p.is_verified,
    p.name,
    p.slug,
    p.category,
    p.description,
    p.province,
    p.district,
    p.city,
    p.neighborhood,
    p.address,
    p.price_tier,
    p.tags,
    p.whatsapp,
    p.phone,
    p.cover_image_url,
    ST_Y(p.location::geometry) AS lat,
    ST_X(p.location::geometry) AS lng,
    p.created_at,
    p.updated_at
  FROM public.places p
  WHERE p.slug = target_slug
  LIMIT 1;
$$;

-- 6C. Nearby / Regional Posts (Live Pulse) via direct PostGIS spatial join
DROP FUNCTION IF EXISTS public.get_nearby_posts(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.get_nearby_posts(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], TEXT, TEXT, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.get_nearby_posts(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], TEXT, TEXT, TEXT, INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION public.get_nearby_posts(
  user_lat DOUBLE PRECISION,
  user_lng DOUBLE PRECISION,
  radius_meters INTEGER DEFAULT NULL,
  filter_category TEXT DEFAULT NULL,
  filter_tags TEXT[] DEFAULT NULL,
  filter_province TEXT DEFAULT NULL,
  filter_district TEXT DEFAULT NULL,
  search_query TEXT DEFAULT NULL,
  page_limit INTEGER DEFAULT 30,
  page_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  place_id UUID,
  author_id UUID,
  post_type TEXT,
  caption TEXT,
  media_urls TEXT[],
  event_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  place_name TEXT,
  place_slug TEXT,
  place_category TEXT,
  place_neighborhood TEXT,
  place_city TEXT,
  place_district TEXT,
  place_province TEXT,
  distance_meters DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SET search_path = public, extensions
AS $$
  SELECT
    po.id,
    po.place_id,
    po.author_id,
    po.post_type,
    po.caption,
    po.media_urls,
    po.event_date,
    po.created_at,
    p.name AS place_name,
    p.slug AS place_slug,
    p.category AS place_category,
    p.neighborhood AS place_neighborhood,
    p.city AS place_city,
    p.district AS place_district,
    p.province AS place_province,
    ST_Distance(
      p.location,
      ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography
    ) AS distance_meters
  FROM public.posts po
  INNER JOIN public.places p ON p.id = po.place_id
  WHERE
    (
      radius_meters IS NULL
      OR radius_meters <= 0
      OR ST_DWithin(
        p.location,
        ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography,
        LEAST(GREATEST(radius_meters, 50), 100000)
      )
    )
    AND (filter_category IS NULL OR p.category = filter_category)
    AND (filter_tags IS NULL OR p.tags @> filter_tags)
    AND (filter_province IS NULL OR LOWER(p.province) = LOWER(filter_province))
    AND (filter_district IS NULL OR LOWER(p.district) = LOWER(filter_district))
    AND (
      search_query IS NULL
      OR BTRIM(search_query) = ''
      OR p.name ILIKE '%' || BTRIM(search_query) || '%'
      OR p.city ILIKE '%' || BTRIM(search_query) || '%'
      OR COALESCE(p.neighborhood, '') ILIKE '%' || BTRIM(search_query) || '%'
      OR COALESCE(p.district, '') ILIKE '%' || BTRIM(search_query) || '%'
      OR COALESCE(po.caption, '') ILIKE '%' || BTRIM(search_query) || '%'
    )
  ORDER BY po.created_at DESC, po.id DESC
  LIMIT LEAST(GREATEST(COALESCE(page_limit, 30), 1), 100)
  OFFSET GREATEST(COALESCE(page_offset, 0), 0);
$$;

-- 7. Explicit Schema, Table & RPC Grants + Row Level Security (RLS)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT SELECT ON
  public.profiles,
  public.places,
  public.posts,
  public.saved_lists,
  public.saved_list_items
TO anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.get_nearby_places(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], TEXT, TEXT, TEXT, INTEGER, INTEGER),
  public.get_place_by_slug(TEXT),
  public.get_nearby_posts(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], TEXT, TEXT, TEXT, INTEGER, INTEGER)
TO anon, authenticated, service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claim_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_reports ENABLE ROW LEVEL SECURITY;

-- Public read access where intended; direct client writes denied by default.
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone" ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Places are viewable by everyone" ON public.places;
CREATE POLICY "Places are viewable by everyone" ON public.places FOR SELECT USING (true);

DROP POLICY IF EXISTS "Posts are viewable by everyone" ON public.posts;
CREATE POLICY "Posts are viewable by everyone" ON public.posts FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public lists are viewable by everyone" ON public.saved_lists;
CREATE POLICY "Public lists are viewable by everyone" ON public.saved_lists
  FOR SELECT USING (is_public = true OR auth.uid() = user_id);

DROP POLICY IF EXISTS "List items are viewable if list is viewable" ON public.saved_list_items;
CREATE POLICY "List items are viewable if list is viewable" ON public.saved_list_items
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM public.saved_lists l
    WHERE l.id = saved_list_items.list_id AND (l.is_public OR l.user_id = auth.uid())
  ));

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

-- Atomic service-role claim approval & rejection RPCs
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

  UPDATE public.places
    SET owner_id = selected_claim.user_id,
        is_claimed = true,
        is_verified = true,
        updated_at = now()
    WHERE id = target_place_id
    RETURNING * INTO selected_place;

  UPDATE public.claim_requests SET status = 'approved' WHERE id = claim_id;
  UPDATE public.claim_requests
    SET status = 'rejected'
    WHERE place_id = target_place_id AND id <> claim_id AND status = 'pending';

  RETURN jsonb_build_object('place', to_jsonb(selected_place));
END;
$$;
REVOKE ALL ON FUNCTION public.approve_claim(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_claim(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.reject_claim(claim_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  selected_claim public.claim_requests%ROWTYPE;
BEGIN
  SELECT * INTO selected_claim FROM public.claim_requests c WHERE c.id = claim_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
  IF selected_claim.status <> 'pending' THEN
    RETURN jsonb_build_object('error', 'conflict');
  END IF;

  UPDATE public.claim_requests SET status = 'rejected' WHERE id = claim_id RETURNING * INTO selected_claim;
  RETURN jsonb_build_object('claim', to_jsonb(selected_claim));
END;
$$;
REVOKE ALL ON FUNCTION public.reject_claim(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reject_claim(uuid) TO service_role;

-- 8. Supabase Storage `media` bucket & ownership-scoped RLS policies
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'media',
      'media',
      true,
      1048576,
      ARRAY['image/webp', 'image/jpeg', 'image/png']
    )
    ON CONFLICT (id) DO UPDATE SET
      public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

    DROP POLICY IF EXISTS "Public media is readable by everyone" ON storage.objects;
    CREATE POLICY "Public media is readable by everyone"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'media');

    DROP POLICY IF EXISTS "Authenticated users upload to own folder" ON storage.objects;
    CREATE POLICY "Authenticated users upload to own folder"
      ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'media'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );

    DROP POLICY IF EXISTS "Authenticated users delete own media" ON storage.objects;
    CREATE POLICY "Authenticated users delete own media"
      ON storage.objects FOR DELETE TO authenticated
      USING (
        bucket_id = 'media'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping storage.objects policy setup due to privileges; configure in Supabase Dashboard.';
END;
$$;

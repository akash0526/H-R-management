-- ============================================================================
-- Migration 003: Nationwide Nepal Discovery (All 7 Provinces, All 77 Districts,
-- Wide Trekking Radii up to 100 km, and Nationwide Place/Town Search)
-- Run after migrations 001 and 002.
-- ============================================================================

BEGIN;

-- 1. Store administrative province & district on places for nationwide filtering
ALTER TABLE public.places
  ADD COLUMN IF NOT EXISTS province TEXT,
  ADD COLUMN IF NOT EXISTS district TEXT;

CREATE INDEX IF NOT EXISTS idx_places_province ON public.places (province);
CREATE INDEX IF NOT EXISTS idx_places_district ON public.places (district);

-- 2. Upgrade get_nearby_places to support both Radius mode (up to 100 km) AND
--    Province / District / All-Nepal / Keyword search mode (radius_meters IS NULL).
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

-- 3. Upgrade get_place_by_slug to include province & district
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

-- 4. Upgrade get_nearby_posts to support nationwide / province / district / radius scopes
DROP FUNCTION IF EXISTS public.get_nearby_posts(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.get_nearby_posts(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], TEXT, TEXT, INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION public.get_nearby_posts(
  user_lat DOUBLE PRECISION,
  user_lng DOUBLE PRECISION,
  radius_meters INTEGER DEFAULT NULL,
  filter_category TEXT DEFAULT NULL,
  filter_tags TEXT[] DEFAULT NULL,
  filter_province TEXT DEFAULT NULL,
  filter_district TEXT DEFAULT NULL,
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
  ORDER BY po.created_at DESC, po.id DESC
  LIMIT LEAST(GREATEST(COALESCE(page_limit, 30), 1), 100)
  OFFSET GREATEST(COALESCE(page_offset, 0), 0);
$$;

COMMIT;

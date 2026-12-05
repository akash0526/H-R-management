-- ============================================================================
-- Migration 004: Explicit PostgreSQL Schema/Table/RPC Grants & Pulse Search
-- Fixes `permission denied for table places` on Supabase projects where
-- default privileges on `public` were not auto-granted to `service_role` / `anon`.
-- ============================================================================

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

-- Upgrade get_nearby_posts to accept optional search_query matching get_nearby_places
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

GRANT EXECUTE ON FUNCTION
  public.get_nearby_places(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], TEXT, TEXT, TEXT, INTEGER, INTEGER),
  public.get_place_by_slug(TEXT),
  public.get_nearby_posts(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], TEXT, TEXT, TEXT, INTEGER, INTEGER)
TO anon, authenticated, service_role;

-- ============================================================================
-- Migration 002: Fix PostGIS pagination, Live Pulse coverage, single-place
-- coordinates, competing claim rejection, and Storage bucket RLS.
-- Run after schema.sql + 001_security_hardening.sql on staging/production.
-- ============================================================================

BEGIN;

-- 1. Add external_source_id to places (nullable, unique) so future seed imports
--    can match stable external IDs without overwriting claimed businesses.
ALTER TABLE public.places
  ADD COLUMN IF NOT EXISTS external_source_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_places_external_source_id
  ON public.places (external_source_id)
  WHERE external_source_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_posts_created_at
  ON public.posts (created_at DESC);

-- 2. Drop legacy get_nearby_places overloads before recreating with full return columns
--    and working bounded LIMIT / OFFSET + deterministic tie-breaker ordering.
DROP FUNCTION IF EXISTS public.get_nearby_places(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[]);
DROP FUNCTION IF EXISTS public.get_nearby_places(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], INTEGER, INTEGER);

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
  owner_id UUID,
  is_claimed BOOLEAN,
  is_verified BOOLEAN,
  name TEXT,
  slug TEXT,
  category TEXT,
  description TEXT,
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
    ST_DWithin(
      p.location,
      ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography,
      LEAST(GREATEST(COALESCE(radius_meters, 5000), 50), 50000)
    )
    AND (filter_category IS NULL OR p.category = filter_category)
    AND (filter_tags IS NULL OR p.tags @> filter_tags)
  ORDER BY distance_meters ASC, p.id ASC
  LIMIT LEAST(GREATEST(COALESCE(page_limit, 20), 1), 100)
  OFFSET GREATEST(COALESCE(page_offset, 0), 0);
$$;

-- 3. Single place lookup returning decoded lat/lng coordinates for map & directions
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

-- 4. Direct PostGIS nearby posts query (eliminates the 50-place cap on Live Pulse)
DROP FUNCTION IF EXISTS public.get_nearby_posts(DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, TEXT, TEXT[], INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION public.get_nearby_posts(
  user_lat DOUBLE PRECISION,
  user_lng DOUBLE PRECISION,
  radius_meters INTEGER DEFAULT 5000,
  filter_category TEXT DEFAULT NULL,
  filter_tags TEXT[] DEFAULT NULL,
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
    ST_Distance(
      p.location,
      ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography
    ) AS distance_meters
  FROM public.posts po
  INNER JOIN public.places p ON p.id = po.place_id
  WHERE
    ST_DWithin(
      p.location,
      ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography,
      LEAST(GREATEST(COALESCE(radius_meters, 5000), 50), 50000)
    )
    AND (filter_category IS NULL OR p.category = filter_category)
    AND (filter_tags IS NULL OR p.tags @> filter_tags)
  ORDER BY po.created_at DESC, po.id DESC
  LIMIT LEAST(GREATEST(COALESCE(page_limit, 30), 1), 100)
  OFFSET GREATEST(COALESCE(page_offset, 0), 0);
$$;

-- 5. Update approve_claim to also reject competing pending claims on the same place,
--    and add service-role-only reject_claim.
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

-- 6. Supabase Storage: create `media` bucket (1 MB limit, image MIME types only)
--    and scope uploads/deletes to the authenticated user's own `<uid>/` folder.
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

COMMIT;

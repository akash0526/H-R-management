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

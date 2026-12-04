import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import { supabase } from './supabase';
import { requireAuth, AuthenticatedRequest } from './auth';

dotenv.config();

export const app = express();
const PORT = process.env.PORT || 4000;

app.use(
  cors({
    origin: process.env.FRONTEND_URL || '*',
  })
);
// In-memory limits are per process; configure a shared store/trusted proxy for production.
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 200, standardHeaders: true, legacyHeaders: false }));
app.use('/api/places/:id/report', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }));
app.use(express.json({ limit: '64kb' }));

// 1. Health Check (used by Render & UptimeRobot to keep free tier awake)
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 2. Discover Nearby Places (calls PostGIS RPC `get_nearby_places`)
// Example: GET /api/places/nearby?lat=28.2096&lng=83.9595&radius=5000&category=cafe&tags=fast_wifi,mountain_view
app.get('/api/places/nearby', async (req: Request, res: Response) => {
  try {
    const lat = parseFloat(req.query.lat as string);
    const lng = parseFloat(req.query.lng as string);
    const radius = req.query.radius ? parseInt(req.query.radius as string, 10) : 5000;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
    const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : 0;
    const category = (req.query.category as string) || null;
    const tagsParam = req.query.tags as string | undefined;
    const tags = tagsParam ? tagsParam.split(',').map((t) => t.trim()).filter(Boolean) : null;

    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const { data, error } = await supabase.rpc('get_nearby_places', {
      user_lat: lat,
      user_lng: lng,
      radius_meters: radius,
      filter_category: category,
      filter_tags: tags,
      page_limit: limit,
      page_offset: offset,
    });

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const places = data || [];
    res.json({ places, hasMore: places.length === limit });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 2B. Live Social Pulse: Recent Posts from Nearby Places
app.get('/api/posts/nearby', async (req: Request, res: Response) => {
  try {
    const lat = parseFloat(req.query.lat as string);
    const lng = parseFloat(req.query.lng as string);
    const radius = req.query.radius ? parseInt(req.query.radius as string, 10) : 5000;

    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const { data: nearbyPlaces, error: placesError } = await supabase.rpc('get_nearby_places', {
      user_lat: lat,
      user_lng: lng,
      radius_meters: radius,
      filter_category: null,
      filter_tags: null,
    });

    if (placesError) {
      res.status(500).json({ error: placesError.message });
      return;
    }

    const placeIds = (nearbyPlaces || []).map((p: { id: string }) => p.id);
    if (placeIds.length === 0) {
      res.json({ posts: [] });
      return;
    }

    const { data: posts, error: postsError } = await supabase
      .from('posts')
      .select('*, places(id, name, slug, category, neighborhood, city)')
      .in('place_id', placeIds)
      .order('created_at', { ascending: false })
      .limit(30);

    if (postsError) {
      res.status(500).json({ error: postsError.message });
      return;
    }

    res.json({ posts: posts || [] });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 3. Get Single Place Profile + Recent Posts
app.get('/api/places/:slug', async (req: Request, res: Response) => {
  try {
    const { slug } = req.params;

    const { data: place, error: placeError } = await supabase
      .from('places')
      .select('*')
      .eq('slug', slug)
      .single();

    if (placeError || !place) {
      res.status(404).json({ error: 'Place not found' });
      return;
    }

    const { data: posts, error: postsError } = await supabase
      .from('posts')
      .select('*')
      .eq('place_id', place.id)
      .order('created_at', { ascending: false })
      .limit(20);

    if (postsError) {
      res.status(500).json({ error: postsError.message });
      return;
    }

    res.json({ place, posts: posts || [] });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 4. Create a New Place (Business Onboarding — Protected)
app.post('/api/places', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const owner_id = req.userId!;
    const {
      name,
      category,
      description,
      city,
      neighborhood,
      address,
      lat,
      lng,
      price_tier,
      tags,
      whatsapp,
      phone,
      cover_image_url,
    } = req.body;

    if (!name || !category || !city || lat === undefined || lng === undefined) {
      res.status(400).json({
        error: 'name, category, city, lat, and lng are required.',
      });
      return;
    }

    const slug = `${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-4)}`;

    const { data, error } = await supabase
      .from('places')
      .insert({
        owner_id,
        is_claimed: true, // Self-managed, not verified.
        name,
        slug,
        category,
        description,
        city,
        neighborhood,
        address,
        location: `POINT(${lng} ${lat})`,
        price_tier: price_tier || 'mid',
        tags: tags || [],
        whatsapp,
        phone,
        cover_image_url,
      })
      .select()
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.status(201).json({ place: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 5. Create a New Post for a Place (Protected)
app.post('/api/posts', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const author_id = req.userId!;
    const { place_id, post_type, caption, media_urls, event_date } = req.body;

    if (!place_id || !caption) {
      res.status(400).json({ error: 'place_id and caption are required.' });
      return;
    }

    const { data: ownedPlace, error: ownerError } = await supabase
      .from('places').select('id').eq('id', place_id).eq('owner_id', author_id).maybeSingle();
    if (ownerError) {
      res.status(500).json({ error: 'Could not verify place ownership.' });
      return;
    }
    if (!ownedPlace) {
      res.status(403).json({ error: 'Only the place owner can publish posts.' });
      return;
    }

    const { data, error } = await supabase
      .from('posts')
      .insert({
        place_id,
        author_id,
        post_type: post_type || 'update',
        caption,
        media_urls: media_urls || [],
        event_date: event_date || null,
      })
      .select()
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.status(201).json({ post: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 6. Get Saved Trip Boards for Authenticated User
app.get('/api/lists', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.userId!;

    const { data, error } = await supabase
      .from('saved_lists')
      .select('*, saved_list_items(place_id, places(id, name, slug, category, city, neighborhood, cover_image_url))')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.json({ lists: data || [] });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 7. Create a Saved Trip Board (Protected)
app.post('/api/lists', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user_id = req.userId!;
    const { title, is_public } = req.body;
    if (typeof title !== 'string' || !title.trim() || title.length > 120 || (is_public !== undefined && typeof is_public !== 'boolean')) {
      res.status(400).json({ error: 'A title up to 120 characters and a boolean is_public are required.' });
      return;
    }

    const { data, error } = await supabase
      .from('saved_lists')
      .insert({ user_id, title: title.trim(), is_public: is_public ?? false })
      .select()
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.status(201).json({ list: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 8. Add a Place to a Saved Trip Board (Protected)
app.post('/api/lists/:id/items', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { place_id } = req.body;
    if (!place_id) {
      res.status(400).json({ error: 'place_id is required.' });
      return;
    }

    const { data: ownedList, error: listError } = await supabase
      .from('saved_lists').select('id').eq('id', id).eq('user_id', req.userId!).maybeSingle();
    if (listError) {
      res.status(500).json({ error: 'Could not verify board ownership.' });
      return;
    }
    if (!ownedList) {
      res.status(404).json({ error: 'Board not found.' });
      return;
    }

    const { data, error } = await supabase
      .from('saved_list_items')
      .upsert({ list_id: id, place_id }, { onConflict: 'list_id,place_id' })
      .select()
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.status(201).json({ item: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 8B. Public Shareable Trip Board
app.get('/api/boards/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { data, error } = await supabase
      .from('saved_lists')
      .select('id, title, is_public, created_at, saved_list_items(place_id, places(id, name, slug, category, city, neighborhood, cover_image_url, whatsapp, phone))')
      .eq('id', id)
      .eq('is_public', true)
      .single();

    if (error || !data) {
      res.status(404).json({ error: 'Trip Board not found or private' });
      return;
    }

    res.json({ board: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 9. Submit a Claim Request for an Unclaimed Seeded Place (Protected)
app.post('/api/places/:id/claim', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.userId!;
    const { phone, role, notes } = req.body;

    if (!phone) {
      res.status(400).json({ error: 'A WhatsApp or phone number is required for verification.' });
      return;
    }

    const { data: existing, error: fetchError } = await supabase
      .from('places')
      .select('id, is_claimed')
      .eq('id', id)
      .single();

    if (fetchError || !existing) {
      res.status(404).json({ error: 'Place not found' });
      return;
    }

    if (existing.is_claimed) {
      res.status(409).json({ error: 'This place has already been claimed.' });
      return;
    }

    const { data, error } = await supabase
      .from('claim_requests')
      .insert({
        place_id: id,
        user_id: userId,
        phone,
        role: role || 'owner',
        notes: notes || null,
        status: 'pending',
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        res.status(409).json({ error: 'You already submitted a claim for this place.' });
        return;
      }
      res.status(500).json({ error: 'Could not submit claim.' });
      return;
    }

    res.status(201).json({
      claim: data,
      message: 'Claim request submitted! We will verify via WhatsApp/phone shortly.',
    });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 10. Report / Suggest Edit for a Place (Public)
app.post('/api/places/:id/report', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { reason, details } = req.body;
    if (!reason) {
      res.status(400).json({ error: 'reason is required.' });
      return;
    }

    const { data, error } = await supabase
      .from('place_reports')
      .insert({ place_id: id, reason, details: details || null })
      .select()
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.status(201).json({ report: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 11. Admin: Approve a Pending Claim Request (Protected)
app.post('/api/admin/claims/:claimId/approve', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const adminId = process.env.ADMIN_USER_ID?.trim();
    if (!adminId || req.userId !== adminId) {
      res.status(403).json({ error: 'Forbidden: Admin access required.' });
      return;
    }

    // The database function locks the listing and performs all changes atomically.
    const { data, error } = await supabase.rpc('approve_claim', { claim_id: req.params.claimId });
    if (error) {
      console.error('Claim approval failed:', error.message);
      res.status(500).json({ error: 'Could not approve claim.' });
      return;
    }
    if (data?.error === 'not_found') {
      res.status(404).json({ error: 'Claim request not found.' });
      return;
    }
    if (data?.error) {
      res.status(409).json({ error: 'Claim is no longer pending or the place already has an owner.' });
      return;
    }
    res.json({ place: data.place, message: 'Claim approved and business verified.' });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Backend API listening on port ${PORT}`);
  });
}

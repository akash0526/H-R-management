import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import { supabase, isSupabaseConfigured } from './supabase';
import {
  requireAuth,
  requireAdmin,
  isConfiguredAdmin,
  AuthenticatedRequest,
} from './auth';
import {
  VALID_CATEGORIES,
  VALID_PRICE_TIERS,
  VALID_POST_TYPES,
  VALID_CLAIM_ROLES,
  VALID_REPORT_STATUSES,
  VALID_TAGS,
  isUuid,
  isValidSlug,
  isOneOf,
  parseCoordinates,
  parseBoundedInt,
  sanitizeOptionalText,
  sanitizeRequiredText,
  sanitizePhone,
  validateHttpsUrl,
  validateMediaUrls,
  validateTags,
  slugifyPlaceName,
} from './validation';

dotenv.config();

export const app = express();
const PORT = Number(process.env.PORT) || 4000;
const HOST = process.env.HOST || '0.0.0.0';

if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedOrigins.length > 0) {
        callback(null, allowedOrigins.includes(origin));
        return;
      }
      if (process.env.NODE_ENV === 'production') {
        callback(null, false);
        return;
      }
      callback(null, true);
    },
  })
);

app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again shortly.' },
  })
);
app.use(
  '/api/places/:id/report',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many reports submitted. Please try again later.' },
  })
);
app.use(express.json({ limit: '64kb' }));

app.use('/api', (_req: Request, res: Response, next) => {
  if (!isSupabaseConfigured && process.env.NODE_ENV !== 'test') {
    res.status(503).json({
      error:
        'Supabase is not configured yet. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env to connect your database.',
    });
    return;
  }
  next();
});

function logDbError(context: string, err: unknown) {
  if (process.env.NODE_ENV !== 'test') {
    const message =
      err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : String(err);
    console.error(`[${context}]`, message);
  }
}

// 1. Health Check
app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    supabaseConfigured: isSupabaseConfigured,
    timestamp: new Date().toISOString(),
  });
});

// 1B. Current User Identity & Admin Flag
app.get('/api/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({
    userId: req.userId!,
    email: req.userEmail || null,
    isAdmin: isConfiguredAdmin(req.userId),
  });
});

// 2. Discover Nearby Places (calls PostGIS RPC `get_nearby_places` with limit+1 pagination)
app.get('/api/places/nearby', async (req: Request, res: Response) => {
  try {
    const coords = parseCoordinates(req.query.lat, req.query.lng);
    if (!coords) {
      res.status(400).json({ error: 'Valid lat (-90..90) and lng (-180..180) are required.' });
      return;
    }

    const radius = parseBoundedInt(req.query.radius, 5000, 50, 50000);
    const limit = parseBoundedInt(req.query.limit, 20, 1, 50);
    const offset = parseBoundedInt(req.query.offset, 0, 0, 10000);
    if (radius === null || limit === null || offset === null) {
      res.status(400).json({ error: 'radius, limit, and offset must be valid integers.' });
      return;
    }

    const rawCategory = req.query.category ? String(req.query.category).trim() : '';
    if (rawCategory && !isOneOf(rawCategory, VALID_CATEGORIES)) {
      res.status(400).json({ error: 'Invalid category filter.' });
      return;
    }

    const tagsParam = req.query.tags ? String(req.query.tags) : '';
    const parsedTags = tagsParam
      ? tagsParam
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [];
    for (const tag of parsedTags) {
      if (!isOneOf(tag, VALID_TAGS)) {
        res.status(400).json({ error: `Invalid tag filter: ${tag}` });
        return;
      }
    }

    const { data, error } = await supabase.rpc('get_nearby_places', {
      user_lat: coords.lat,
      user_lng: coords.lng,
      radius_meters: radius,
      filter_category: rawCategory || null,
      filter_tags: parsedTags.length > 0 ? parsedTags : null,
      page_limit: limit + 1,
      page_offset: offset,
    });

    if (error) {
      logDbError('GET /api/places/nearby', error);
      res.status(500).json({ error: 'Failed to load nearby places.' });
      return;
    }

    const rows = Array.isArray(data) ? data : [];
    const hasMore = rows.length > limit;
    const places = hasMore ? rows.slice(0, limit) : rows;
    res.json({ places, hasMore });
  } catch (err) {
    logDbError('GET /api/places/nearby unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 2B. Live Social Pulse: Recent Posts from Nearby Places (direct PostGIS spatial join)
app.get('/api/posts/nearby', async (req: Request, res: Response) => {
  try {
    const coords = parseCoordinates(req.query.lat, req.query.lng);
    if (!coords) {
      res.status(400).json({ error: 'Valid lat (-90..90) and lng (-180..180) are required.' });
      return;
    }

    const radius = parseBoundedInt(req.query.radius, 5000, 50, 50000);
    const limit = parseBoundedInt(req.query.limit, 30, 1, 50);
    const offset = parseBoundedInt(req.query.offset, 0, 0, 10000);
    if (radius === null || limit === null || offset === null) {
      res.status(400).json({ error: 'radius, limit, and offset must be valid integers.' });
      return;
    }

    const rawCategory = req.query.category ? String(req.query.category).trim() : '';
    if (rawCategory && !isOneOf(rawCategory, VALID_CATEGORIES)) {
      res.status(400).json({ error: 'Invalid category filter.' });
      return;
    }

    const tagsParam = req.query.tags ? String(req.query.tags) : '';
    const parsedTags = tagsParam
      ? tagsParam
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [];
    for (const tag of parsedTags) {
      if (!isOneOf(tag, VALID_TAGS)) {
        res.status(400).json({ error: `Invalid tag filter: ${tag}` });
        return;
      }
    }

    const { data, error } = await supabase.rpc('get_nearby_posts', {
      user_lat: coords.lat,
      user_lng: coords.lng,
      radius_meters: radius,
      filter_category: rawCategory || null,
      filter_tags: parsedTags.length > 0 ? parsedTags : null,
      page_limit: limit + 1,
      page_offset: offset,
    });

    if (error) {
      logDbError('GET /api/posts/nearby', error);
      res.status(500).json({ error: 'Failed to load nearby updates.' });
      return;
    }

    const rows = Array.isArray(data) ? data : [];
    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;

    const posts = sliced.map((row: any) => ({
      id: row.id,
      place_id: row.place_id,
      author_id: row.author_id,
      post_type: row.post_type,
      caption: row.caption,
      media_urls: row.media_urls || [],
      event_date: row.event_date || null,
      created_at: row.created_at,
      distance_meters: row.distance_meters,
      places: row.places || {
        id: row.place_id,
        name: row.place_name,
        slug: row.place_slug,
        category: row.place_category,
        neighborhood: row.place_neighborhood,
        city: row.place_city,
      },
    }));

    res.json({ posts, hasMore });
  } catch (err) {
    logDbError('GET /api/posts/nearby unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 3. Get Single Place Profile + Decoded Lat/Lng + Recent Posts
app.get('/api/places/:slug', async (req: Request, res: Response) => {
  try {
    const { slug } = req.params;
    if (!isValidSlug(slug)) {
      res.status(400).json({ error: 'Invalid place slug.' });
      return;
    }

    let place: any = null;
    const { data: rpcData, error: rpcError } = await supabase.rpc('get_place_by_slug', {
      target_slug: slug,
    });

    if (!rpcError && Array.isArray(rpcData) && rpcData.length > 0) {
      place = rpcData[0];
    } else {
      // Graceful fallback for environments before migration 002 is applied
      const { data: fallbackPlace, error: fallbackError } = await supabase
        .from('places')
        .select(
          'id, owner_id, is_claimed, is_verified, name, slug, category, description, city, neighborhood, address, price_tier, tags, whatsapp, phone, cover_image_url, created_at, updated_at'
        )
        .eq('slug', slug)
        .maybeSingle();

      if (fallbackError) {
        logDbError('GET /api/places/:slug', fallbackError);
        res.status(500).json({ error: 'Failed to load place.' });
        return;
      }
      place = fallbackPlace;
    }

    if (!place) {
      res.status(404).json({ error: 'Place not found' });
      return;
    }

    const { data: posts, error: postsError } = await supabase
      .from('posts')
      .select('id, place_id, author_id, post_type, caption, media_urls, event_date, created_at')
      .eq('place_id', place.id)
      .order('created_at', { ascending: false })
      .limit(20);

    if (postsError) {
      logDbError('GET /api/places/:slug posts', postsError);
      res.status(500).json({ error: 'Failed to load place posts.' });
      return;
    }

    res.json({ place, posts: posts || [] });
  } catch (err) {
    logDbError('GET /api/places/:slug unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 4. Create a New Place (Business Onboarding — Protected)
app.post('/api/places', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const owner_id = req.userId!;
    const nameRes = sanitizeRequiredText(req.body.name, 'Business name', 120);
    if (!nameRes.ok) {
      res.status(400).json({ error: nameRes.error });
      return;
    }

    const cityRes = sanitizeRequiredText(req.body.city, 'City', 80);
    if (!cityRes.ok) {
      res.status(400).json({ error: cityRes.error });
      return;
    }

    if (!isOneOf(req.body.category, VALID_CATEGORIES)) {
      res.status(400).json({ error: 'A valid category is required.' });
      return;
    }

    const coords = parseCoordinates(req.body.lat, req.body.lng);
    if (!coords) {
      res.status(400).json({ error: 'Valid lat (-90..90) and lng (-180..180) are required.' });
      return;
    }

    const priceTier = req.body.price_tier ?? 'mid';
    if (!isOneOf(priceTier, VALID_PRICE_TIERS)) {
      res.status(400).json({ error: 'Invalid price_tier.' });
      return;
    }

    const descRes = sanitizeOptionalText(req.body.description, 2000);
    const neighRes = sanitizeOptionalText(req.body.neighborhood, 100);
    const addrRes = sanitizeOptionalText(req.body.address, 250);
    if (!descRes.ok || !neighRes.ok || !addrRes.ok) {
      res.status(400).json({
        error:
          (!descRes.ok && descRes.error) ||
          (!neighRes.ok && neighRes.error) ||
          (!addrRes.ok && addrRes.error) ||
          'Invalid text field.',
      });
      return;
    }

    const tagsRes = validateTags(req.body.tags);
    if (!tagsRes.ok) {
      res.status(400).json({ error: tagsRes.error });
      return;
    }

    const whatsappRes = sanitizePhone(req.body.whatsapp, false);
    const phoneRes = sanitizePhone(req.body.phone, false);
    if (!whatsappRes.ok || !phoneRes.ok) {
      res.status(400).json({ error: (!whatsappRes.ok ? whatsappRes.error : !phoneRes.ok ? phoneRes.error : 'Invalid phone') });
      return;
    }

    const coverRes = validateHttpsUrl(req.body.cover_image_url);
    if (!coverRes.ok) {
      res.status(400).json({ error: coverRes.error });
      return;
    }

    const slug = slugifyPlaceName(nameRes.value);

    const { data, error } = await supabase
      .from('places')
      .insert({
        owner_id,
        is_claimed: true, // Self-managed, not verified until operator review
        is_verified: false,
        name: nameRes.value,
        slug,
        category: req.body.category,
        description: descRes.value,
        city: cityRes.value,
        neighborhood: neighRes.value,
        address: addrRes.value,
        location: `POINT(${coords.lng} ${coords.lat})`,
        price_tier: priceTier,
        tags: tagsRes.value,
        whatsapp: whatsappRes.value,
        phone: phoneRes.value,
        cover_image_url: coverRes.value,
      })
      .select()
      .single();

    if (error) {
      logDbError('POST /api/places', error);
      res.status(500).json({ error: 'Could not create business listing.' });
      return;
    }

    res.status(201).json({ place: data });
  } catch (err) {
    logDbError('POST /api/places unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 4B. Update an Owned Place (Owner Only — Protected)
app.patch('/api/places/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid place ID.' });
      return;
    }

    const { data: ownedPlace, error: ownerError } = await supabase
      .from('places')
      .select('id')
      .eq('id', id)
      .eq('owner_id', req.userId!)
      .maybeSingle();

    if (ownerError) {
      logDbError('PATCH /api/places/:id owner check', ownerError);
      res.status(500).json({ error: 'Could not verify place ownership.' });
      return;
    }
    if (!ownedPlace) {
      res.status(403).json({ error: 'Only the place owner can edit this listing.' });
      return;
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (req.body.name !== undefined) {
      const nameRes = sanitizeRequiredText(req.body.name, 'Business name', 120);
      if (!nameRes.ok) {
        res.status(400).json({ error: nameRes.error });
        return;
      }
      updates.name = nameRes.value;
    }

    if (req.body.city !== undefined) {
      const cityRes = sanitizeRequiredText(req.body.city, 'City', 80);
      if (!cityRes.ok) {
        res.status(400).json({ error: cityRes.error });
        return;
      }
      updates.city = cityRes.value;
    }

    if (req.body.category !== undefined) {
      if (!isOneOf(req.body.category, VALID_CATEGORIES)) {
        res.status(400).json({ error: 'Invalid category.' });
        return;
      }
      updates.category = req.body.category;
    }

    if (req.body.price_tier !== undefined) {
      if (!isOneOf(req.body.price_tier, VALID_PRICE_TIERS)) {
        res.status(400).json({ error: 'Invalid price_tier.' });
        return;
      }
      updates.price_tier = req.body.price_tier;
    }

    if (req.body.lat !== undefined || req.body.lng !== undefined) {
      const coords = parseCoordinates(req.body.lat, req.body.lng);
      if (!coords) {
        res.status(400).json({ error: 'Both valid lat and lng are required when updating coordinates.' });
        return;
      }
      updates.location = `POINT(${coords.lng} ${coords.lat})`;
    }

    if (req.body.description !== undefined) {
      const r = sanitizeOptionalText(req.body.description, 2000);
      if (!r.ok) {
        res.status(400).json({ error: r.error });
        return;
      }
      updates.description = r.value;
    }

    if (req.body.neighborhood !== undefined) {
      const r = sanitizeOptionalText(req.body.neighborhood, 100);
      if (!r.ok) {
        res.status(400).json({ error: r.error });
        return;
      }
      updates.neighborhood = r.value;
    }

    if (req.body.address !== undefined) {
      const r = sanitizeOptionalText(req.body.address, 250);
      if (!r.ok) {
        res.status(400).json({ error: r.error });
        return;
      }
      updates.address = r.value;
    }

    if (req.body.tags !== undefined) {
      const tagsRes = validateTags(req.body.tags);
      if (!tagsRes.ok) {
        res.status(400).json({ error: tagsRes.error });
        return;
      }
      updates.tags = tagsRes.value;
    }

    if (req.body.whatsapp !== undefined) {
      const r = sanitizePhone(req.body.whatsapp, false);
      if (!r.ok) {
        res.status(400).json({ error: r.error });
        return;
      }
      updates.whatsapp = r.value;
    }

    if (req.body.phone !== undefined) {
      const r = sanitizePhone(req.body.phone, false);
      if (!r.ok) {
        res.status(400).json({ error: r.error });
        return;
      }
      updates.phone = r.value;
    }

    if (req.body.cover_image_url !== undefined) {
      const r = validateHttpsUrl(req.body.cover_image_url);
      if (!r.ok) {
        res.status(400).json({ error: r.error });
        return;
      }
      updates.cover_image_url = r.value;
    }

    const { data, error } = await supabase
      .from('places')
      .update(updates)
      .eq('id', id)
      .eq('owner_id', req.userId!)
      .select()
      .single();

    if (error) {
      logDbError('PATCH /api/places/:id', error);
      res.status(500).json({ error: 'Could not update listing.' });
      return;
    }

    res.json({ place: data });
  } catch (err) {
    logDbError('PATCH /api/places/:id unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 5. Create a New Post for a Place (Owner Only — Protected)
app.post('/api/posts', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const author_id = req.userId!;
    const { place_id, post_type, caption, media_urls, event_date } = req.body;

    if (!isUuid(place_id)) {
      res.status(400).json({ error: 'A valid place_id UUID is required.' });
      return;
    }

    const captionRes = sanitizeRequiredText(caption, 'Caption', 1000);
    if (!captionRes.ok) {
      res.status(400).json({ error: captionRes.error });
      return;
    }

    const resolvedPostType = post_type ?? 'update';
    if (!isOneOf(resolvedPostType, VALID_POST_TYPES)) {
      res.status(400).json({ error: 'Invalid post_type.' });
      return;
    }

    const mediaRes = validateMediaUrls(media_urls);
    if (!mediaRes.ok) {
      res.status(400).json({ error: mediaRes.error });
      return;
    }

    let parsedEventDate: string | null = null;
    if (event_date !== undefined && event_date !== null && event_date !== '') {
      const ts = Date.parse(String(event_date));
      if (Number.isNaN(ts)) {
        res.status(400).json({ error: 'Invalid event_date timestamp.' });
        return;
      }
      parsedEventDate = new Date(ts).toISOString();
    }

    const { data: ownedPlace, error: ownerError } = await supabase
      .from('places')
      .select('id')
      .eq('id', place_id)
      .eq('owner_id', author_id)
      .maybeSingle();

    if (ownerError) {
      logDbError('POST /api/posts owner check', ownerError);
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
        post_type: resolvedPostType,
        caption: captionRes.value,
        media_urls: mediaRes.value,
        event_date: parsedEventDate,
      })
      .select()
      .single();

    if (error) {
      logDbError('POST /api/posts', error);
      res.status(500).json({ error: 'Could not publish post.' });
      return;
    }

    res.status(201).json({ post: data });
  } catch (err) {
    logDbError('POST /api/posts unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 5B. Delete a Post (Author or Place Owner — Protected)
app.delete('/api/posts/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid post ID.' });
      return;
    }

    const { data: existingPost, error: fetchError } = await supabase
      .from('posts')
      .select('id, author_id, place_id')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) {
      logDbError('DELETE /api/posts/:id lookup', fetchError);
      res.status(500).json({ error: 'Could not verify post.' });
      return;
    }
    if (!existingPost) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }

    let authorized = existingPost.author_id === req.userId!;
    if (!authorized) {
      const { data: ownedPlace } = await supabase
        .from('places')
        .select('id')
        .eq('id', existingPost.place_id)
        .eq('owner_id', req.userId!)
        .maybeSingle();
      authorized = Boolean(ownedPlace);
    }

    if (!authorized) {
      res.status(403).json({ error: 'Not authorized to delete this post.' });
      return;
    }

    const { error: deleteError } = await supabase.from('posts').delete().eq('id', id);
    if (deleteError) {
      logDbError('DELETE /api/posts/:id', deleteError);
      res.status(500).json({ error: 'Could not delete post.' });
      return;
    }

    res.json({ deleted: true });
  } catch (err) {
    logDbError('DELETE /api/posts/:id unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 6. Get Saved Trip Boards for Authenticated User
app.get('/api/lists', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.userId!;

    const { data, error } = await supabase
      .from('saved_lists')
      .select(
        '*, saved_list_items(place_id, places(id, name, slug, category, city, neighborhood, cover_image_url))'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      logDbError('GET /api/lists', error);
      res.status(500).json({ error: 'Failed to load Trip Boards.' });
      return;
    }

    res.json({ lists: data || [] });
  } catch (err) {
    logDbError('GET /api/lists unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 7. Create a Saved Trip Board (Protected — private by default)
app.post('/api/lists', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user_id = req.userId!;
    const { title, is_public } = req.body;
    if (
      typeof title !== 'string' ||
      !title.trim() ||
      title.trim().length > 120 ||
      (is_public !== undefined && typeof is_public !== 'boolean')
    ) {
      res
        .status(400)
        .json({ error: 'A title up to 120 characters and an optional boolean is_public are required.' });
      return;
    }

    const { data, error } = await supabase
      .from('saved_lists')
      .insert({ user_id, title: title.trim(), is_public: is_public ?? false })
      .select()
      .single();

    if (error) {
      logDbError('POST /api/lists', error);
      res.status(500).json({ error: 'Could not create Trip Board.' });
      return;
    }

    res.status(201).json({ list: data });
  } catch (err) {
    logDbError('POST /api/lists unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 7B. Update Saved Trip Board Title or Privacy (Owner Only — Protected)
app.patch('/api/lists/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid board ID.' });
      return;
    }

    const updates: Record<string, unknown> = {};
    if (req.body.title !== undefined) {
      const titleRes = sanitizeRequiredText(req.body.title, 'Board title', 120);
      if (!titleRes.ok) {
        res.status(400).json({ error: titleRes.error });
        return;
      }
      updates.title = titleRes.value;
    }
    if (req.body.is_public !== undefined) {
      if (typeof req.body.is_public !== 'boolean') {
        res.status(400).json({ error: 'is_public must be a boolean.' });
        return;
      }
      updates.is_public = req.body.is_public;
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: 'Provide title or is_public to update.' });
      return;
    }

    const { data: ownedList, error: listError } = await supabase
      .from('saved_lists')
      .select('id')
      .eq('id', id)
      .eq('user_id', req.userId!)
      .maybeSingle();

    if (listError) {
      logDbError('PATCH /api/lists/:id owner check', listError);
      res.status(500).json({ error: 'Could not verify board ownership.' });
      return;
    }
    if (!ownedList) {
      res.status(404).json({ error: 'Board not found.' });
      return;
    }

    const { data, error } = await supabase
      .from('saved_lists')
      .update(updates)
      .eq('id', id)
      .eq('user_id', req.userId!)
      .select()
      .single();

    if (error) {
      logDbError('PATCH /api/lists/:id', error);
      res.status(500).json({ error: 'Could not update board.' });
      return;
    }

    res.json({ list: data });
  } catch (err) {
    logDbError('PATCH /api/lists/:id unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 7C. Delete a Saved Trip Board (Owner Only — Protected)
app.delete('/api/lists/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid board ID.' });
      return;
    }

    const { data: ownedList, error: listError } = await supabase
      .from('saved_lists')
      .select('id')
      .eq('id', id)
      .eq('user_id', req.userId!)
      .maybeSingle();

    if (listError) {
      logDbError('DELETE /api/lists/:id owner check', listError);
      res.status(500).json({ error: 'Could not verify board ownership.' });
      return;
    }
    if (!ownedList) {
      res.status(404).json({ error: 'Board not found.' });
      return;
    }

    const { error } = await supabase
      .from('saved_lists')
      .delete()
      .eq('id', id)
      .eq('user_id', req.userId!);

    if (error) {
      logDbError('DELETE /api/lists/:id', error);
      res.status(500).json({ error: 'Could not delete board.' });
      return;
    }

    res.json({ deleted: true });
  } catch (err) {
    logDbError('DELETE /api/lists/:id unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 8. Add a Place to a Saved Trip Board (Owner Only — Protected)
app.post('/api/lists/:id/items', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { place_id } = req.body;
    if (!isUuid(id) || !isUuid(place_id)) {
      res.status(400).json({ error: 'Valid board ID and place_id UUIDs are required.' });
      return;
    }

    const { data: ownedList, error: listError } = await supabase
      .from('saved_lists')
      .select('id')
      .eq('id', id)
      .eq('user_id', req.userId!)
      .maybeSingle();

    if (listError) {
      logDbError('POST /api/lists/:id/items owner check', listError);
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
      logDbError('POST /api/lists/:id/items', error);
      res.status(500).json({ error: 'Could not save place to board.' });
      return;
    }

    res.status(201).json({ item: data });
  } catch (err) {
    logDbError('POST /api/lists/:id/items unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 8A. Remove a Place from a Saved Trip Board (Owner Only — Protected)
app.delete(
  '/api/lists/:id/items/:placeId',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id, placeId } = req.params;
      if (!isUuid(id) || !isUuid(placeId)) {
        res.status(400).json({ error: 'Valid board ID and placeId UUIDs are required.' });
        return;
      }

      const { data: ownedList, error: listError } = await supabase
        .from('saved_lists')
        .select('id')
        .eq('id', id)
        .eq('user_id', req.userId!)
        .maybeSingle();

      if (listError) {
        logDbError('DELETE /api/lists/:id/items/:placeId owner check', listError);
        res.status(500).json({ error: 'Could not verify board ownership.' });
        return;
      }
      if (!ownedList) {
        res.status(404).json({ error: 'Board not found.' });
        return;
      }

      const { error } = await supabase
        .from('saved_list_items')
        .delete()
        .eq('list_id', id)
        .eq('place_id', placeId);

      if (error) {
        logDbError('DELETE /api/lists/:id/items/:placeId', error);
        res.status(500).json({ error: 'Could not remove place from board.' });
        return;
      }

      res.json({ removed: true });
    } catch (err) {
      logDbError('DELETE /api/lists/:id/items/:placeId unexpected', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// 8B. Public Shareable Trip Board
app.get('/api/boards/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid board ID.' });
      return;
    }

    const { data, error } = await supabase
      .from('saved_lists')
      .select(
        'id, title, is_public, created_at, saved_list_items(place_id, places(id, name, slug, category, city, neighborhood, cover_image_url, whatsapp, phone))'
      )
      .eq('id', id)
      .eq('is_public', true)
      .maybeSingle();

    if (error) {
      logDbError('GET /api/boards/:id', error);
      res.status(500).json({ error: 'Failed to load Trip Board.' });
      return;
    }
    if (!data) {
      res.status(404).json({ error: 'Trip Board not found or private' });
      return;
    }

    res.json({ board: data });
  } catch (err) {
    logDbError('GET /api/boards/:id unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 9. Submit a Claim Request for an Unclaimed Seeded Place (Protected)
app.post('/api/places/:id/claim', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid place ID.' });
      return;
    }

    const userId = req.userId!;
    const phoneRes = sanitizePhone(req.body.phone, true);
    if (!phoneRes.ok || !phoneRes.value) {
      res.status(400).json({ error: 'A valid WhatsApp or phone number is required for verification.' });
      return;
    }

    const role = req.body.role ?? 'owner';
    if (!isOneOf(role, VALID_CLAIM_ROLES)) {
      res.status(400).json({ error: 'Role must be owner or manager.' });
      return;
    }

    const notesRes = sanitizeOptionalText(req.body.notes, 500);
    if (!notesRes.ok) {
      res.status(400).json({ error: notesRes.error });
      return;
    }

    const { data: existing, error: fetchError } = await supabase
      .from('places')
      .select('id, is_claimed')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) {
      logDbError('POST /api/places/:id/claim lookup', fetchError);
      res.status(500).json({ error: 'Could not verify place.' });
      return;
    }
    if (!existing) {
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
        phone: phoneRes.value,
        role,
        notes: notesRes.value,
        status: 'pending',
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        res.status(409).json({ error: 'You already submitted a claim for this place.' });
        return;
      }
      logDbError('POST /api/places/:id/claim insert', error);
      res.status(500).json({ error: 'Could not submit claim.' });
      return;
    }

    res.status(201).json({
      claim: data,
      message: 'Claim request submitted! We will verify via WhatsApp/phone shortly.',
    });
  } catch (err) {
    logDbError('POST /api/places/:id/claim unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 10. Report / Suggest Edit for a Place (Public, Rate-Limited)
app.post('/api/places/:id/report', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid place ID.' });
      return;
    }

    const reasonRes = sanitizeRequiredText(req.body.reason, 'Reason', 120);
    if (!reasonRes.ok) {
      res.status(400).json({ error: reasonRes.error });
      return;
    }

    const detailsRes = sanitizeOptionalText(req.body.details, 1000);
    if (!detailsRes.ok) {
      res.status(400).json({ error: detailsRes.error });
      return;
    }

    const { data: existingPlace, error: placeError } = await supabase
      .from('places')
      .select('id')
      .eq('id', id)
      .maybeSingle();

    if (placeError) {
      logDbError('POST /api/places/:id/report lookup', placeError);
      res.status(500).json({ error: 'Could not verify place.' });
      return;
    }
    if (!existingPlace) {
      res.status(404).json({ error: 'Place not found.' });
      return;
    }

    const { data, error } = await supabase
      .from('place_reports')
      .insert({ place_id: id, reason: reasonRes.value, details: detailsRes.value })
      .select()
      .single();

    if (error) {
      logDbError('POST /api/places/:id/report insert', error);
      res.status(500).json({ error: 'Could not submit report.' });
      return;
    }

    res.status(201).json({ report: data });
  } catch (err) {
    logDbError('POST /api/places/:id/report unexpected', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 11. Admin: Overview of Claims & Reports (Fail-Closed Admin Only)
app.get(
  '/api/admin/overview',
  requireAuth,
  requireAdmin,
  async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const [claimsRes, reportsRes] = await Promise.all([
        supabase
          .from('claim_requests')
          .select('*, places(id, name, slug, category, city, is_claimed, is_verified)')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('place_reports')
          .select('*, places(id, name, slug, category, city)')
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      if (claimsRes.error || reportsRes.error) {
        logDbError('GET /api/admin/overview', claimsRes.error || reportsRes.error);
        res.status(500).json({ error: 'Failed to load moderation queue.' });
        return;
      }

      res.json({
        claims: claimsRes.data || [],
        reports: reportsRes.data || [],
      });
    } catch (err) {
      logDbError('GET /api/admin/overview unexpected', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// 11B. Admin: Approve a Pending Claim Request (Fail-Closed Admin Only)
app.post(
  '/api/admin/claims/:claimId/approve',
  requireAuth,
  requireAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { claimId } = req.params;
      if (!isUuid(claimId)) {
        res.status(400).json({ error: 'Invalid claimId.' });
        return;
      }

      const { data, error } = await supabase.rpc('approve_claim', { claim_id: claimId });
      if (error) {
        logDbError('POST /api/admin/claims/:claimId/approve', error);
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
      logDbError('POST /api/admin/claims/:claimId/approve unexpected', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// 11C. Admin: Reject a Pending Claim Request (Fail-Closed Admin Only)
app.post(
  '/api/admin/claims/:claimId/reject',
  requireAuth,
  requireAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { claimId } = req.params;
      if (!isUuid(claimId)) {
        res.status(400).json({ error: 'Invalid claimId.' });
        return;
      }

      const { data, error } = await supabase.rpc('reject_claim', { claim_id: claimId });
      if (error) {
        logDbError('POST /api/admin/claims/:claimId/reject', error);
        res.status(500).json({ error: 'Could not reject claim.' });
        return;
      }
      if (data?.error === 'not_found') {
        res.status(404).json({ error: 'Claim request not found.' });
        return;
      }
      if (data?.error) {
        res.status(409).json({ error: 'Claim is no longer pending.' });
        return;
      }
      res.json({ claim: data.claim, message: 'Claim request rejected.' });
    } catch (err) {
      logDbError('POST /api/admin/claims/:claimId/reject unexpected', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// 11D. Admin: Update Place Report Status (Fail-Closed Admin Only)
app.patch(
  '/api/admin/reports/:reportId',
  requireAuth,
  requireAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { reportId } = req.params;
      if (!isUuid(reportId)) {
        res.status(400).json({ error: 'Invalid reportId.' });
        return;
      }

      const { status } = req.body;
      if (!isOneOf(status, VALID_REPORT_STATUSES)) {
        res.status(400).json({ error: 'status must be open or resolved.' });
        return;
      }

      const { data, error } = await supabase
        .from('place_reports')
        .update({ status })
        .eq('id', reportId)
        .select()
        .maybeSingle();

      if (error) {
        logDbError('PATCH /api/admin/reports/:reportId', error);
        res.status(500).json({ error: 'Could not update report.' });
        return;
      }
      if (!data) {
        res.status(404).json({ error: 'Report not found.' });
        return;
      }

      res.json({ report: data });
    } catch (err) {
      logDbError('PATCH /api/admin/reports/:reportId unexpected', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`Backend API listening on http://${HOST}:${PORT}`);
  });
}

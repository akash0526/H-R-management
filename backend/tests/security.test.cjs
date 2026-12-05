process.env.NODE_ENV = 'test';

const { test, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { supabase } = require('../dist/supabase');
const { app } = require('../dist/index');

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const PLACE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BOARD_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OTHER_BOARD_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const CLAIM_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const REPORT_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const POST_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

// Stateful mock DB that actually checks .eq() column & value filters!
let currentUser = { id: USER_A, email: 'owner@example.com' };
let dbTables = {};
let rpcCalls = [];
let rpcHandler = async () => ({ data: [], error: null });
let lastInsert = null;
let lastUpdate = null;

function resetMockState() {
  currentUser = { id: USER_A, email: 'owner@example.com' };
  rpcCalls = [];
  lastInsert = null;
  lastUpdate = null;
  dbTables = {
    places: [
      {
        id: PLACE_ID,
        owner_id: USER_A,
        is_claimed: true,
        is_verified: false,
        name: 'Himalayan Java Lakeside',
        slug: 'himalayan-java-lakeside',
        category: 'cafe',
        city: 'Pokhara',
      },
    ],
    posts: [
      {
        id: POST_ID,
        place_id: PLACE_ID,
        author_id: USER_A,
        post_type: 'update',
        caption: 'Fresh pour-over today!',
        media_urls: [],
        created_at: new Date().toISOString(),
      },
    ],
    saved_lists: [
      {
        id: BOARD_ID,
        user_id: USER_A,
        title: 'My Pokhara Cafes',
        is_public: false,
        created_at: new Date().toISOString(),
      },
      {
        id: OTHER_BOARD_ID,
        user_id: USER_B,
        title: 'User B Private Board',
        is_public: false,
        created_at: new Date().toISOString(),
      },
    ],
    saved_list_items: [],
    claim_requests: [],
    place_reports: [{ id: REPORT_ID, place_id: PLACE_ID, reason: 'Wrong pin', status: 'open' }],
  };
}

resetMockState();

supabase.auth.getUser = async (token) => {
  if (token === 'invalid') {
    return { data: { user: null }, error: { message: 'Invalid JWT' } };
  }
  return { data: { user: currentUser }, error: null };
};

supabase.rpc = async (fnName, params) => {
  rpcCalls.push({ fnName, params });
  return rpcHandler(fnName, params);
};

supabase.from = (table) => {
  const filters = [];
  let pendingOp = 'select';
  let payload = null;
  let simulatedError = null;

  const matchesFilters = (row) =>
    filters.every(({ col, val }) => row[col] === val);

  let countMode = false;
  const builder = {
    select(_cols, opts) {
      if (opts && opts.count) countMode = true;
      return builder;
    },
    eq(col, val) {
      filters.push({ col, val });
      return builder;
    },
    order() {
      return builder;
    },
    limit() {
      return builder;
    },
    insert(body) {
      pendingOp = 'insert';
      payload = body;
      lastInsert = { table, body };
      return builder;
    },
    upsert(body) {
      pendingOp = 'upsert';
      payload = body;
      lastInsert = { table, body };
      return builder;
    },
    update(body) {
      pendingOp = 'update';
      payload = body;
      lastUpdate = { table, body, filters: [...filters] };
      return builder;
    },
    delete() {
      pendingOp = 'delete';
      return builder;
    },
    async maybeSingle() {
      if (simulatedError) return { data: null, error: simulatedError };
      const rows = dbTables[table] || [];
      if (pendingOp === 'update') {
        const idx = rows.findIndex(matchesFilters);
        if (idx === -1) return { data: null, error: null };
        rows[idx] = { ...rows[idx], ...payload };
        return { data: rows[idx], error: null };
      }
      const found = rows.find(matchesFilters) || null;
      return { data: found, error: null };
    },
    async single() {
      if (simulatedError) return { data: null, error: simulatedError };
      const rows = dbTables[table] || [];
      if (pendingOp === 'insert' || pendingOp === 'upsert') {
        const created = { id: '99999999-9999-4999-8999-999999999999', ...payload };
        rows.push(created);
        return { data: created, error: null };
      }
      if (pendingOp === 'update') {
        const idx = rows.findIndex(matchesFilters);
        if (idx === -1) return { data: null, error: { message: 'Row not found' } };
        rows[idx] = { ...rows[idx], ...payload };
        return { data: rows[idx], error: null };
      }
      const found = rows.find(matchesFilters);
      if (!found) return { data: null, error: { message: 'No rows' } };
      return { data: found, error: null };
    },
    then(resolve, reject) {
      try {
        const rows = dbTables[table] || [];
        if (pendingOp === 'delete') {
          dbTables[table] = rows.filter((r) => !matchesFilters(r));
          return Promise.resolve({ data: null, error: null }).then(resolve, reject);
        }
        const matched = rows.filter(matchesFilters);
        return Promise.resolve({
          data: matched,
          error: null,
          count: countMode ? matched.length : null,
        }).then(resolve, reject);
      } catch (e) {
        return Promise.reject(e).then(resolve, reject);
      }
    },
  };
  return builder;
};

const server = app.listen(0, '127.0.0.1');
after(() => server.close());
beforeEach(() => resetMockState());

async function request(method, path, body = undefined, token = 'valid-token') {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

test('pagination & validation: nearby places requests limit+1, slices accurately, and masks DB errors', async () => {
  // Invalid coordinates rejected with 400
  assert.equal((await request('GET', '/api/places/nearby?lat=999&lng=83.9', undefined, null)).status, 400);
  assert.equal((await request('GET', '/api/places/nearby?lat=28.2&lng=83.9&category=invalid_cat', undefined, null)).status, 400);

  // Return 3 rows when limit=2 -> hasMore must be true and places length must be 2
  rpcHandler = async () => ({
    data: [{ id: '1', name: 'A' }, { id: '2', name: 'B' }, { id: '3', name: 'C' }],
    error: null,
  });
  const page1 = await request('GET', '/api/places/nearby?lat=28.2096&lng=83.9595&limit=2&offset=20', undefined, null);
  assert.equal(page1.status, 200);
  assert.equal(page1.body.places.length, 2);
  assert.equal(page1.body.hasMore, true);
  assert.equal(rpcCalls[0].params.page_limit, 3); // limit + 1!
  assert.equal(rpcCalls[0].params.page_offset, 20);

  // Internal DB error must NOT leak raw SQL text to client
  rpcHandler = async () => ({
    data: null,
    error: { message: 'SECRET_POSTGRES_INTERNAL_SCHEMA_DETAIL' },
  });
  const failed = await request('GET', '/api/places/nearby?lat=28.2096&lng=83.9595', undefined, null);
  assert.equal(failed.status, 500);
  assert.ok(!JSON.stringify(failed.body).includes('SECRET_POSTGRES_INTERNAL_SCHEMA_DETAIL'));
});

test('Live Pulse calls get_nearby_posts directly with category & tag filters', async () => {
  rpcHandler = async () => ({
    data: [
      {
        id: POST_ID,
        place_id: PLACE_ID,
        author_id: USER_A,
        post_type: 'special',
        caption: 'Momos!',
        media_urls: [],
        created_at: new Date().toISOString(),
        place_name: 'Himalayan Java',
        place_slug: 'himalayan-java',
        place_category: 'cafe',
        place_city: 'Pokhara',
        distance_meters: 120,
      },
    ],
    error: null,
  });

  const res = await request(
    'GET',
    '/api/posts/nearby?lat=28.2096&lng=83.9595&radius=1000&category=cafe&tags=fast_wifi',
    undefined,
    null
  );
  assert.equal(res.status, 200);
  assert.equal(rpcCalls[0].fnName, 'get_nearby_posts');
  assert.deepEqual(rpcCalls[0].params.filter_tags, ['fast_wifi']);
  assert.equal(res.body.posts[0].places.slug, 'himalayan-java');
});

test('ownership enforcement checks actual column filters on posts, places, and boards', async () => {
  // Missing auth -> 401
  assert.equal(
    (await request('POST', '/api/posts', { place_id: PLACE_ID, caption: 'Hi' }, null)).status,
    401
  );

  // Non-owner USER_B tries to post to USER_A's place -> 403
  currentUser = { id: USER_B, email: 'intruder@example.com' };
  assert.equal(
    (await request('POST', '/api/posts', { place_id: PLACE_ID, caption: 'Spoofed post' })).status,
    403
  );

  // Non-owner USER_B tries to edit USER_A's place -> 403
  assert.equal(
    (await request('PATCH', `/api/places/${PLACE_ID}`, { name: 'Hacked Name' })).status,
    403
  );

  // Owner USER_A posts with http:// (non-https) media URL -> 400
  currentUser = { id: USER_A, email: 'owner@example.com' };
  assert.equal(
    (
      await request('POST', '/api/posts', {
        place_id: PLACE_ID,
        caption: 'Photo',
        media_urls: ['http://insecure.example.com/a.jpg'],
      })
    ).status,
    400
  );

  // Owner USER_A posts valid https media -> 201
  const createdPost = await request('POST', '/api/posts', {
    place_id: PLACE_ID,
    caption: 'Live acoustic session tonight!',
    post_type: 'event',
    media_urls: ['https://example.supabase.co/storage/v1/object/public/media/pic.webp'],
  });
  assert.equal(createdPost.status, 201);
  assert.equal(lastInsert.body.author_id, USER_A);

  // Board ownership: USER_A cannot add items to or toggle privacy on USER_B's board
  assert.equal(
    (await request('POST', `/api/lists/${OTHER_BOARD_ID}/items`, { place_id: PLACE_ID })).status,
    404
  );
  assert.equal(
    (await request('PATCH', `/api/lists/${OTHER_BOARD_ID}`, { is_public: true })).status,
    404
  );

  // USER_A can create private-by-default board, add item, and toggle is_public
  const newBoard = await request('POST', '/api/lists', { title: 'Butwal Food Trail' });
  assert.equal(newBoard.status, 201);
  assert.equal(lastInsert.body.is_public, false);

  assert.equal(
    (await request('POST', `/api/lists/${BOARD_ID}/items`, { place_id: PLACE_ID })).status,
    201
  );
  const toggled = await request('PATCH', `/api/lists/${BOARD_ID}`, { is_public: true });
  assert.equal(toggled.status, 200);
  assert.equal(toggled.body.list.is_public, true);
});

test('admin endpoints fail closed when ADMIN_USER_ID is unset or mismatched, and succeed for admin', async () => {
  delete process.env.ADMIN_USER_ID;
  assert.equal((await request('GET', '/api/admin/overview')).status, 403);
  assert.equal((await request('POST', `/api/admin/claims/${CLAIM_ID}/approve`)).status, 403);

  process.env.ADMIN_USER_ID = USER_B;
  assert.equal((await request('POST', `/api/admin/claims/${CLAIM_ID}/approve`)).status, 403);
  assert.equal(rpcCalls.length, 0);

  process.env.ADMIN_USER_ID = USER_A;
  rpcHandler = async () => ({ data: { error: 'conflict' }, error: null });
  assert.equal((await request('POST', `/api/admin/claims/${CLAIM_ID}/approve`)).status, 409);

  rpcHandler = async () => ({ data: { place: { id: PLACE_ID } }, error: null });
  assert.equal((await request('POST', `/api/admin/claims/${CLAIM_ID}/approve`)).status, 200);

  rpcHandler = async () => ({ data: { claim: { id: CLAIM_ID, status: 'rejected' } }, error: null });
  assert.equal((await request('POST', `/api/admin/claims/${CLAIM_ID}/reject`)).status, 200);

  const reportPatch = await request('PATCH', `/api/admin/reports/${REPORT_ID}`, {
    status: 'resolved',
  });
  assert.equal(reportPatch.status, 200);
  assert.equal(reportPatch.body.report.status, 'resolved');
});

test('public report endpoint validates place existence and enforces 10-per-IP rate limit', async () => {
  const unknownPlace = '00000000-0000-4000-8000-000000000000';
  assert.equal(
    (await request('POST', `/api/places/${unknownPlace}/report`, { reason: 'closed' }, null)).status,
    404
  );

  // Already used 1 request on the rate limiter above; 9 more should return 201, then 11th returns 429
  for (let i = 0; i < 9; i++) {
    const res = await request('POST', `/api/places/${PLACE_ID}/report`, { reason: 'closed' }, null);
    assert.equal(res.status, 201);
  }
  const rateLimited = await request(
    'POST',
    `/api/places/${PLACE_ID}/report`,
    { reason: 'closed' },
    null
  );
  assert.equal(rateLimited.status, 429);
});

test('All-Nepal /api/regions, province/district search, and auto-inferred district onboarding work', async () => {
  const regions = await request('GET', '/api/regions', undefined, null);
  assert.equal(regions.status, 200);
  assert.equal(regions.body.totalProvinces, 7);
  assert.equal(regions.body.totalDistricts, 77);

  // Invalid province or district returns 400
  assert.equal((await request('GET', '/api/places/nearby?province=Atlantis', undefined, null)).status, 400);
  assert.equal((await request('GET', '/api/places/nearby?district=Narnia', undefined, null)).status, 400);

  // District query without explicit lat/lng/radius automatically centers on district & sets radius_meters = null
  rpcHandler = async () => ({ data: [], error: null });
  const ilamRes = await request('GET', '/api/places/nearby?district=Ilam&q=tea', undefined, null);
  assert.equal(ilamRes.status, 200);
  const lastRpc = rpcCalls[rpcCalls.length - 1];
  assert.equal(lastRpc.fnName, 'get_nearby_places');
  assert.equal(lastRpc.params.filter_district, 'Ilam');
  assert.equal(lastRpc.params.filter_province, 'Koshi');
  assert.equal(lastRpc.params.radius_meters, null);
  assert.equal(lastRpc.params.search_query, 'tea');

  // Creating a place in Dhangadhi (Kailali, Sudurpashchim) auto-infers district & province when omitted
  const created = await request('POST', '/api/places', {
    name: 'Far West Heritage Cafe',
    category: 'cafe',
    city: 'Dhangadhi',
    lat: 28.694,
    lng: 80.587,
  });
  assert.equal(created.status, 201);
  assert.equal(lastInsert.body.district, 'Kailali');
  assert.equal(lastInsert.body.province, 'Sudurpashchim');
});


test('listing creation rejects a duplicate name nearby, caps listings per user, and uses city-based slugs for non-Latin names', async () => {
  const body = { name: 'Himalayan Java Lakeside', category: 'cafe', city: 'Pokhara', lat: 28.2096, lng: 83.9595 };

  // A same-named listing already sits within the duplicate radius -> 409, nothing inserted
  rpcHandler = async (fnName) =>
    fnName === 'get_nearby_places'
      ? { data: [{ name: 'himalayan  java lakeside!', slug: 'himalayan-java-lakeside' }], error: null }
      : { data: [], error: null };
  const dup = await request('POST', '/api/places', body);
  assert.equal(dup.status, 409);
  assert.equal(dup.body.existing_slug, 'himalayan-java-lakeside');
  assert.equal(lastInsert, null, 'no listing may be inserted for a duplicate');

  // The duplicate check must search around the submitted coordinates
  const dupCall = rpcCalls[rpcCalls.length - 1];
  assert.equal(dupCall.fnName, 'get_nearby_places');
  assert.equal(dupCall.params.radius_meters, 500);

  // Per-user cap: the user already owns 20 listings -> 429
  const ownedBefore = dbTables.places.length;
  dbTables.places = [
    ...dbTables.places,
    ...Array.from({ length: 20 }, (_, i) => ({ id: `p${i}`, owner_id: USER_A, name: `Filler ${i}` })),
  ];
  rpcHandler = async () => ({ data: [], error: null });
  const capped = await request('POST', '/api/places', { ...body, name: 'Brand New Cafe' });
  assert.equal(capped.status, 429);
  dbTables.places = dbTables.places.slice(0, ownedBefore);

  // Non-Latin name falls back to the city for the slug, and a new listing is created
  const created = await request('POST', '/api/places', {
    name: 'साेरुप निवास',
    category: 'hotel',
    city: 'Butwal',
    lat: 27.7006,
    lng: 83.4484,
  });
  assert.equal(created.status, 201);
  assert.match(lastInsert.body.slug, /^butwal-[a-z0-9]+$/);
});

test('discovery search escapes LIKE wildcards so "%" and "_" match literally', async () => {
  rpcHandler = async () => ({ data: [], error: null });
  await request('GET', '/api/places/nearby?lat=27.7&lng=85.3&q=100%25_off', undefined, null);
  const lastRpc = rpcCalls[rpcCalls.length - 1];
  assert.equal(lastRpc.params.search_query, '100\\%\\_off');
});

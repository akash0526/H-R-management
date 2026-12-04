const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { supabase } = require('../dist/supabase');
const { app } = require('../dist/index');
// Isolated API tests with a fake client, not database/RLS tests.
let user = 'user-a';
let ownerMatch = false;
let listMatch = false;
let insertBody;
let rpcResult = { data: { error: 'conflict' }, error: null };
let rpcCalls = 0;
supabase.auth.getUser = async () => ({ data: { user: { id: user } }, error: null });
supabase.rpc = async () => { rpcCalls++; return rpcResult; };
supabase.from = (table) => ({
  select() { return this; }, eq() { return this; },
  maybeSingle: async () => ({ data: (table === 'places' ? ownerMatch : listMatch) ? { id: 'owned' } : null, error: null }),
  insert(body) { insertBody = body; return this; },
  upsert(body) { insertBody = body; return this; },
  single: async () => ({ data: { id: 'created' }, error: null }),
});
const server = app.listen(0, '127.0.0.1');
after(() => server.close());
async function post(path, body = {}, token = true) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer fake' } : {}) }, body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
test('security controls reject unauthorized writes and fail closed', async () => {
  assert.equal((await post('/api/posts', { place_id: 'p', caption: 'hello' }, false)).status, 401);
  ownerMatch = false;
  assert.equal((await post('/api/posts', { place_id: 'p', caption: 'hello' })).status, 403);
  ownerMatch = true;
  assert.equal((await post('/api/posts', { place_id: 'p', caption: 'hello' })).status, 201);
  assert.equal(insertBody.author_id, 'user-a');
  listMatch = false;
  assert.equal((await post('/api/lists/other/items', { place_id: 'p' })).status, 404);
  listMatch = true;
  assert.equal((await post('/api/lists/mine/items', { place_id: 'p' })).status, 201);
  assert.equal((await post('/api/lists', { title: 'Private board' })).status, 201);
  assert.equal(insertBody.is_public, false);
  delete process.env.ADMIN_USER_ID;
  assert.equal((await post('/api/admin/claims/c/approve')).status, 403);
  process.env.ADMIN_USER_ID = 'other';
  assert.equal((await post('/api/admin/claims/c/approve')).status, 403);
  assert.equal(rpcCalls, 0);
  process.env.ADMIN_USER_ID = 'user-a';
  assert.equal((await post('/api/admin/claims/c/approve')).status, 409);
  rpcResult = { data: { place: { id: 'p' } }, error: null };
  assert.equal((await post('/api/admin/claims/c/approve')).status, 200);
});
test('public report endpoint has its own per-IP limit', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await post('/api/places/p/report', { reason: 'closed' }, false)).status, 201);
  const result = await fetch(`http://127.0.0.1:${server.address().port}/api/places/p/report`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'closed' }) });
  assert.equal(result.status, 429);
});

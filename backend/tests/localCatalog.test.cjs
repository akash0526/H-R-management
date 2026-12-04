const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  getLocalSeedCatalog,
  queryLocalNearbyPlaces,
  findLocalPlaceBySlug,
  getNepalRegionDirectory,
} = require('../dist/localCatalog');
const { VALID_PROVINCE_NAMES, NEPAL_DISTRICTS } = require('../dist/nepalRegions');
const { VALID_CATEGORIES } = require('../dist/validation');

test('All-Nepal region directory exposes all 7 Provinces and all 77 official Districts', () => {
  const dir = getNepalRegionDirectory(true);
  assert.equal(dir.totalProvinces, 7);
  assert.equal(dir.totalDistricts, 77);
  assert.equal(dir.provinces.length, 7);
  assert.equal(dir.districts.length, 77);

  // Every one of the 7 provinces has places in the cleaned seed catalog
  for (const prov of dir.provinces) {
    assert.ok(
      prov.placeCount > 0,
      `Expected listings in ${prov.name} Province, got ${prov.placeCount}`
    );
  }
});

test('cleaned Nepal seed catalog satisfies schema, 7-province/77-district, contact, and copyright invariants', () => {
  const catalog = getLocalSeedCatalog();
  assert.ok(catalog.length > 7000, `Expected >7000 cleaned places, got ${catalog.length}`);

  const validDistrictNames = new Set(NEPAL_DISTRICTS.map((d) => d.name));
  const slugs = new Set();

  for (const place of catalog) {
    assert.ok(place.name && place.name.trim().length >= 2, 'Every place must have a clean name');
    assert.ok(!/\b(boys|girls|student|kmc)\s+hostel\b/i.test(place.name), `Student dorm leaked: ${place.name}`);
    assert.ok(!/\beducational\s+hub\b/i.test(place.name), `Educational hub leaked: ${place.name}`);
    assert.ok(VALID_CATEGORIES.includes(place.category), `Invalid category: ${place.category}`);
    assert.ok(VALID_PROVINCE_NAMES.includes(place.province), `Invalid province: ${place.province}`);
    assert.ok(validDistrictNames.has(place.district), `Non-canonical district: ${place.district}`);
    assert.ok(place.city && place.city.trim().length > 0, 'Every place must have a resolved city');
    assert.ok(place.lat >= 26.3 && place.lat <= 30.5, `Latitude out of Nepal bounds: ${place.lat}`);
    assert.ok(place.lng >= 80.0 && place.lng <= 88.3, `Longitude out of Nepal bounds: ${place.lng}`);
    assert.ok(!slugs.has(place.slug), `Duplicate slug found: ${place.slug}`);
    slugs.add(place.slug);

    // WhatsApp must ONLY be set for 10-digit Nepal mobile numbers (+977 98... / 97... / 96...)
    if (place.whatsapp) {
      assert.match(place.whatsapp, /^\+977 9[678]\d{8}$/);
    }

    // Scraped spam / boilerplate descriptions must be stripped
    if (place.description) {
      assert.ok(!place.description.includes('electricbodymod'));
      assert.ok(!/get an airbnb for every kind of trip/i.test(place.description));
      assert.ok(!/kidney transplants/i.test(place.description));
    }

    // Only verified Wikimedia Commons URLs may appear in cover_image_url
    if (place.cover_image_url) {
      assert.match(place.cover_image_url, /^https:\/\/(upload|thumb)\.wikimedia\.org\//);
    }
  }
});

test('local discovery works across all 7 provinces: local radius, province/district browse, and nationwide search', () => {
  // 1. Local radius search within 5 km of Butwal (Lumbini Province)
  const butwalRes = queryLocalNearbyPlaces({
    lat: 27.7006,
    lng: 83.4484,
    radiusMeters: 5000,
    category: null,
    tags: null,
    limit: 5,
    offset: 0,
  });

  assert.equal(butwalRes.places.length, 5);
  assert.equal(butwalRes.hasMore, true);
  assert.equal(butwalRes.places[0].city, 'Butwal');
  assert.equal(butwalRes.places[0].district, 'Rupandehi');
  assert.equal(butwalRes.places[0].province, 'Lumbini');
  assert.ok(butwalRes.places[0].distance_meters <= butwalRes.places[4].distance_meters);

  // Page 2 must not overlap with Page 1
  const butwalPage2 = queryLocalNearbyPlaces({
    lat: 27.7006,
    lng: 83.4484,
    radiusMeters: 5000,
    category: null,
    tags: null,
    limit: 5,
    offset: 5,
  });
  const page1Ids = new Set(butwalRes.places.map((p) => p.id));
  for (const p of butwalPage2.places) {
    assert.ok(!page1Ids.has(p.id), `Pagination returned duplicate ID ${p.id}`);
  }

  // 2. Province-wide discovery (radiusMeters: null) in Karnali, Sudurpashchim, Koshi, and Madhesh
  for (const prov of ['Karnali', 'Sudurpashchim', 'Koshi', 'Madhesh']) {
    const provRes = queryLocalNearbyPlaces({
      lat: 28.3949,
      lng: 84.124,
      radiusMeters: null,
      category: null,
      tags: null,
      province: prov,
      limit: 10,
      offset: 0,
    });
    assert.ok(provRes.places.length > 0, `Expected places in ${prov}`);
    assert.ok(provRes.totalMatched >= provRes.places.length);
    for (const p of provRes.places) {
      assert.equal(p.province, prov);
    }
  }

  // 3. District-wide discovery in remote Himalayan & eastern hills (Mustang, Ilam, Mugu)
  for (const dist of ['Mustang', 'Ilam', 'Mugu']) {
    const distRes = queryLocalNearbyPlaces({
      lat: 28.3949,
      lng: 84.124,
      radiusMeters: null,
      category: null,
      tags: null,
      district: dist,
      limit: 10,
      offset: 0,
    });
    assert.ok(distRes.places.length > 0, `Expected places in ${dist} District`);
    for (const p of distRes.places) {
      assert.equal(p.district, dist);
    }
  }

  // 4. Nationwide keyword search (radiusMeters: null, searchQuery: 'Janakpur')
  const searchRes = queryLocalNearbyPlaces({
    lat: 28.3949,
    lng: 84.124,
    radiusMeters: null,
    category: null,
    tags: null,
    searchQuery: 'Janakpur',
    limit: 10,
    offset: 0,
  });
  assert.ok(searchRes.places.length > 0, 'Expected keyword search matches for Janakpur');

  // 5. Single place lookup by slug
  const sampleSlug = butwalRes.places[0].slug;
  const lookedUp = findLocalPlaceBySlug(sampleSlug);
  assert.ok(lookedUp);
  assert.equal(lookedUp.slug, sampleSlug);
  assert.ok(Number.isFinite(lookedUp.lat) && Number.isFinite(lookedUp.lng));
});

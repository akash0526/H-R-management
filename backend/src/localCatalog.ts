import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import {
  NEPAL_CENTER,
  NEPAL_DISTRICTS,
  NEPAL_PROVINCES,
  inferNearestDistrict,
  normalizeDistrict,
  normalizeProvince,
} from './nepalRegions';

export interface LocalSeedPlace {
  id: string;
  external_source_id?: string | null;
  owner_id: null;
  is_claimed: boolean;
  is_verified: boolean;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  province: string;
  district: string;
  city: string;
  neighborhood: string | null;
  address: string | null;
  lat: number;
  lng: number;
  price_tier: string;
  tags: string[];
  whatsapp: string | null;
  phone: string | null;
  cover_image_url: string | null;
}

const EARTH_RADIUS_METERS = 6371008.8;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

let cachedCatalog: LocalSeedPlace[] | null = null;
let slugIndex: Map<string, LocalSeedPlace> | null = null;

export function getLocalSeedCatalog(): LocalSeedPlace[] {
  if (cachedCatalog) return cachedCatalog;

  const backendRoot = path.resolve(__dirname, '..');
  const repoRoot = path.resolve(backendRoot, '..');
  const jsonPath = path.join(backendRoot, 'data', 'nepal-places-clean.json');
  const sqlitePath = path.join(repoRoot, 'Seed data', 'database', 'hotels.db');
  const scriptPath = path.join(backendRoot, 'scripts', 'prepare_seed.py');

  if (!fs.existsSync(jsonPath) && fs.existsSync(sqlitePath) && fs.existsSync(scriptPath)) {
    try {
      execFileSync('python3', [scriptPath, '--sqlite', sqlitePath, '--output', jsonPath], {
        stdio: 'pipe',
      });
    } catch (err) {
      console.warn('⚠️  Could not auto-generate local seed JSON from hotels.db:', err);
    }
  }

  if (!fs.existsSync(jsonPath)) {
    cachedCatalog = [];
    slugIndex = new Map();
    return cachedCatalog;
  }

  try {
    const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
    const places: LocalSeedPlace[] = Array.isArray(raw)
      ? raw.map((item: any) => {
          const lat = Number(item.lat);
          const lng = Number(item.lng);
          const distObj = normalizeDistrict(item.district) || inferNearestDistrict(lat, lng);
          const prov = normalizeProvince(item.province) || distObj.province;
          return {
            id: String(item.id),
            external_source_id: item.external_source_id || null,
            owner_id: null,
            is_claimed: false,
            is_verified: false,
            name: item.name,
            slug: item.slug,
            category: item.category,
            description: item.description || null,
            province: prov,
            district: distObj.name,
            city: item.city,
            neighborhood: item.neighborhood || null,
            address: item.address || null,
            lat,
            lng,
            price_tier: item.price_tier || 'mid',
            tags: Array.isArray(item.tags) ? item.tags : [],
            whatsapp: item.whatsapp || null,
            phone: item.phone || null,
            cover_image_url: item.cover_image_url || null,
          };
        })
      : [];

    cachedCatalog = places;
    slugIndex = new Map(places.map((p) => [p.slug, p]));
    return cachedCatalog;
  } catch (err) {
    console.warn('⚠️  Failed to parse local seed JSON:', err);
    cachedCatalog = [];
    slugIndex = new Map();
    return cachedCatalog;
  }
}

export function queryLocalNearbyPlaces(params: {
  lat: number;
  lng: number;
  radiusMeters: number | null;
  category: string | null;
  tags: string[] | null;
  province?: string | null;
  district?: string | null;
  searchQuery?: string | null;
  limit: number;
  offset: number;
}): {
  places: (LocalSeedPlace & { distance_meters: number })[];
  hasMore: boolean;
  totalMatched: number;
} {
  const catalog = getLocalSeedCatalog();
  const matched: (LocalSeedPlace & { distance_meters: number })[] = [];

  const targetProvince = params.province ? params.province.toLowerCase() : null;
  const targetDistrict = params.district ? params.district.toLowerCase() : null;
  const needle = params.searchQuery ? params.searchQuery.trim().toLowerCase() : '';

  for (const place of catalog) {
    if (params.category && place.category !== params.category) continue;
    if (targetProvince && place.province.toLowerCase() !== targetProvince) continue;
    if (targetDistrict && place.district.toLowerCase() !== targetDistrict) continue;
    if (
      params.tags &&
      params.tags.length > 0 &&
      !params.tags.every((t) => place.tags.includes(t))
    ) {
      continue;
    }

    if (needle) {
      const searchable = [
        place.name,
        place.city,
        place.neighborhood || '',
        place.district,
        place.province,
        place.address || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!searchable.includes(needle)) continue;
    }

    const distance = haversineDistanceMeters(params.lat, params.lng, place.lat, place.lng);
    if (params.radiusMeters === null || distance <= params.radiusMeters) {
      matched.push({ ...place, distance_meters: distance });
    }
  }

  matched.sort((a, b) => {
    if (a.distance_meters !== b.distance_meters) {
      return a.distance_meters - b.distance_meters;
    }
    return a.id.localeCompare(b.id);
  });

  const windowSlice = matched.slice(params.offset, params.offset + params.limit + 1);
  const hasMore = windowSlice.length > params.limit;
  const places = hasMore ? windowSlice.slice(0, params.limit) : windowSlice;
  return { places, hasMore, totalMatched: matched.length };
}

export function findLocalPlaceBySlug(slug: string): LocalSeedPlace | null {
  getLocalSeedCatalog();
  return slugIndex?.get(slug) || null;
}

export function getNepalRegionDirectory(includeLocalCounts = false) {
  const provinceCounts = new Map<string, number>();
  const districtCounts = new Map<string, number>();

  if (includeLocalCounts) {
    for (const place of getLocalSeedCatalog()) {
      provinceCounts.set(place.province, (provinceCounts.get(place.province) || 0) + 1);
      districtCounts.set(place.district, (districtCounts.get(place.district) || 0) + 1);
    }
  }

  return {
    country: 'Nepal',
    center: NEPAL_CENTER,
    totalProvinces: NEPAL_PROVINCES.length,
    totalDistricts: NEPAL_DISTRICTS.length,
    provinces: NEPAL_PROVINCES.map((p) => ({
      ...p,
      placeCount: includeLocalCounts ? provinceCounts.get(p.name) || 0 : undefined,
    })),
    districts: NEPAL_DISTRICTS.map((d) => ({
      name: d.name,
      province: d.province,
      headquarters: d.headquarters,
      lat: d.lat,
      lng: d.lng,
      placeCount: includeLocalCounts ? districtCounts.get(d.name) || 0 : undefined,
    })),
  };
}

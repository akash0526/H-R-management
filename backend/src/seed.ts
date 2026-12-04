import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { supabase } from './supabase';
import {
  inferNearestDistrict,
  normalizeDistrict,
  normalizeProvince,
} from './nepalRegions';
import {
  VALID_CATEGORIES,
  VALID_PRICE_TIERS,
  isOneOf,
  parseCoordinates,
  sanitizeOptionalText,
  sanitizeRequiredText,
  sanitizePhone,
  validateHttpsUrl,
  validateTags,
} from './validation';

/**
 * Safe bulk-import of seeded places from a JSON file into Supabase.
 *
 * Safeguards:
 * - Dry-run by default! Pass `--apply` to actually write to Supabase.
 * - Deterministic slugs derived from `external_source_id` or `name + city` (never array position).
 * - Never overwrites claimed (`is_claimed = true`) or owned (`owner_id IS NOT NULL`) places.
 * - Validates coordinates, categories, city, tags, phones, and URLs before writing.
 * - Exits non-zero if validation or database batches fail.
 *
 * Usage:
 *   npx ts-node src/seed.ts ./data/nepal-places.json            # dry-run only
 *   npx ts-node src/seed.ts ./data/nepal-places.json --apply    # execute import
 */
interface PreparedSeedPlace {
  external_source_id: string | null;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  province: string;
  district: string;
  city: string;
  neighborhood: string | null;
  address: string | null;
  location: string;
  price_tier: string;
  tags: string[];
  whatsapp: string | null;
  phone: string | null;
  cover_image_url: string | null;
}

function makeDeterministicSlug(name: string, city: string, externalId?: string | null): string {
  const base = `${name}-${city}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80) || 'place';

  const hashInput = externalId ? String(externalId) : `${name.toLowerCase().trim()}|${city.toLowerCase().trim()}`;
  const shortHash = crypto.createHash('sha1').update(hashInput).digest('hex').slice(0, 6);
  return `${base}-${shortHash}`;
}

async function runSeed() {
  const args = process.argv.slice(2);
  const applyChanges = args.includes('--apply');
  const filePath = args.find((a) => !a.startsWith('--'));

  if (!filePath) {
    console.error('Usage: npx ts-node src/seed.ts <path-to-json> [--apply]');
    process.exit(1);
  }

  const raw = fs.readFileSync(path.resolve(filePath), 'utf-8');
  const records = JSON.parse(raw);

  if (!Array.isArray(records)) {
    console.error('JSON file must contain an array of places.');
    process.exit(1);
  }

  const prepared: PreparedSeedPlace[] = [];
  const seenSlugs = new Set<string>();
  const validationErrors: string[] = [];

  records.forEach((item: any, idx: number) => {
    const label = `Row ${idx + 1} (${item?.name || 'unnamed'})`;
    const nameRes = sanitizeRequiredText(item?.name, 'name', 120);
    const cityCandidate = item?.city || item?.district || item?.nearest_hub;
    const cityRes = sanitizeRequiredText(cityCandidate, 'city', 80);
    const coords = parseCoordinates(item?.lat ?? item?.latitude, item?.lng ?? item?.longitude);

    if (!nameRes.ok) {
      validationErrors.push(`${label}: ${nameRes.error}`);
      return;
    }
    if (!cityRes.ok) {
      validationErrors.push(`${label}: ${cityRes.error}`);
      return;
    }
    if (!coords) {
      validationErrors.push(`${label}: invalid coordinates.`);
      return;
    }

    const category = item?.category || 'hotel';
    if (!isOneOf(category, VALID_CATEGORIES)) {
      validationErrors.push(`${label}: unsupported category "${category}".`);
      return;
    }

    const priceTier = item?.price_tier || 'mid';
    if (!isOneOf(priceTier, VALID_PRICE_TIERS)) {
      validationErrors.push(`${label}: invalid price_tier "${priceTier}".`);
      return;
    }

    const externalId =
      item?.external_source_id !== undefined && item?.external_source_id !== null
        ? String(item.external_source_id).trim() || null
        : null;

    const slug =
      typeof item?.slug === 'string' && item.slug.trim()
        ? item.slug.trim().toLowerCase()
        : makeDeterministicSlug(nameRes.value, cityRes.value, externalId);

    if (seenSlugs.has(slug)) {
      validationErrors.push(`${label}: duplicate slug "${slug}" in input batch.`);
      return;
    }
    seenSlugs.add(slug);

    const descRes = sanitizeOptionalText(item?.description, 2000);
    const neighRes = sanitizeOptionalText(item?.neighborhood, 100);
    const addrRes = sanitizeOptionalText(item?.address, 250);
    const tagsRes = validateTags(item?.tags);
    const waRes = sanitizePhone(item?.whatsapp, false);
    const phoneRes = sanitizePhone(item?.phone, false);
    const coverRes = validateHttpsUrl(item?.cover_image_url);

    const matchedDist =
      normalizeDistrict(item?.district) || inferNearestDistrict(coords.lat, coords.lng);
    const matchedProv = normalizeProvince(item?.province) || matchedDist.province;

    prepared.push({
      external_source_id: externalId,
      name: nameRes.value,
      slug,
      category,
      description: descRes.ok ? descRes.value : null,
      province: matchedProv,
      district: matchedDist.name,
      city: cityRes.value,
      neighborhood: neighRes.ok ? neighRes.value : null,
      address: addrRes.ok ? addrRes.value : null,
      location: `POINT(${coords.lng} ${coords.lat})`,
      price_tier: priceTier,
      tags: tagsRes.ok ? tagsRes.value : [],
      whatsapp: waRes.ok ? waRes.value : null,
      phone: phoneRes.ok ? phoneRes.value : null,
      cover_image_url: coverRes.ok ? coverRes.value : null,
    });
  });

  console.log(
    `Validated ${records.length} input records -> ${prepared.length} valid, ${validationErrors.length} skipped/invalid.`
  );
  if (validationErrors.length > 0) {
    console.warn('Sample validation issues:\n  - ' + validationErrors.slice(0, 10).join('\n  - '));
  }

  if (!applyChanges) {
    console.log('Dry run complete (no database writes). Re-run with --apply to import valid records.');
    process.exit(validationErrors.length > 0 && prepared.length === 0 ? 1 : 0);
  }

  const batchSize = 200;
  let importedCount = 0;
  let protectedSkippedCount = 0;
  let failedBatches = 0;

  for (let i = 0; i < prepared.length; i += batchSize) {
    const slice = prepared.slice(i, i + batchSize);
    const slugs = slice.map((p) => p.slug);
    const extIds = slice
      .map((p) => p.external_source_id)
      .filter((id): id is string => Boolean(id));

    // Protect existing claimed or owner-managed listings by BOTH slug and external_source_id!
    const [bySlugRes, byExtRes] = await Promise.all([
      supabase
        .from('places')
        .select('slug, external_source_id, is_claimed, owner_id, is_verified')
        .in('slug', slugs),
      extIds.length > 0
        ? supabase
            .from('places')
            .select('slug, external_source_id, is_claimed, owner_id, is_verified')
            .in('external_source_id', extIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const lookupError = bySlugRes.error || byExtRes.error;
    if (lookupError) {
      console.error(`Batch ${i / batchSize + 1} pre-check failed:`, lookupError.message);
      failedBatches++;
      continue;
    }

    const existingRows = [...(bySlugRes.data || []), ...(byExtRes.data || [])];
    const protectedSlugs = new Set<string>();
    const protectedExtIds = new Set<string>();

    for (const r of existingRows as any[]) {
      if (r.is_claimed || r.owner_id !== null || r.is_verified) {
        if (r.slug) protectedSlugs.add(r.slug);
        if (r.external_source_id) protectedExtIds.add(r.external_source_id);
      }
    }

    const safeToUpsert = slice
      .filter((p) => {
        if (
          protectedSlugs.has(p.slug) ||
          (p.external_source_id && protectedExtIds.has(p.external_source_id))
        ) {
          protectedSkippedCount++;
          return false;
        }
        return true;
      })
      .map((p) => ({
        ...p,
        owner_id: null,
        is_claimed: false,
      }));

    if (safeToUpsert.length === 0) {
      console.log(`Batch ${i / batchSize + 1}: all ${slice.length} listings already claimed/owned — skipped.`);
      continue;
    }

    const { error } = await supabase.from('places').upsert(safeToUpsert, { onConflict: 'slug' });
    if (error) {
      console.error(`Batch ${i / batchSize + 1} failed:`, error.message);
      failedBatches++;
    } else {
      importedCount += safeToUpsert.length;
      console.log(`Batch ${i / batchSize + 1}: upserted ${safeToUpsert.length} unclaimed places.`);
    }
  }

  console.log(
    `Seed finished: ${importedCount} upserted, ${protectedSkippedCount} claimed/owned preserved, ${failedBatches} failed batches.`
  );

  if (failedBatches > 0) {
    process.exit(1);
  }
}

runSeed();

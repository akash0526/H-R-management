import fs from 'fs';
import path from 'path';
import { supabase } from './supabase';

/**
 * Bulk-import seeded places from a JSON file into Supabase.
 * Usage: npx ts-node src/seed.ts ./data/nepal-places.json
 */
async function runSeed() {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: npx ts-node src/seed.ts <path-to-json>');
    process.exit(1);
  }

  const raw = fs.readFileSync(path.resolve(filePath), 'utf-8');
  const records = JSON.parse(raw);

  if (!Array.isArray(records)) {
    console.error('JSON file must contain an array of places.');
    process.exit(1);
  }

  console.log(`Loaded ${records.length} places. Importing in batches of 200...`);

  const batchSize = 200;
  for (let i = 0; i < records.length; i += batchSize) {
    const batch = records.slice(i, i + batchSize).map((item: any, idx: number) => {
      const slugBase = (item.name || 'place')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

      return {
        owner_id: null,
        is_claimed: false,
        name: item.name,
        slug: item.slug || `${slugBase}-${i + idx}`,
        category: item.category || 'restaurant',
        description: item.description || null,
        city: item.city || 'Kathmandu',
        neighborhood: item.neighborhood || null,
        address: item.address || null,
        location: `POINT(${item.lng} ${item.lat})`,
        price_tier: item.price_tier || 'mid',
        tags: Array.isArray(item.tags) ? item.tags : [],
        whatsapp: item.whatsapp || null,
        phone: item.phone || null,
        cover_image_url: item.cover_image_url || null,
      };
    });

    const { error } = await supabase.from('places').upsert(batch, { onConflict: 'slug' });
    if (error) {
      console.error(`Batch ${i / batchSize + 1} failed:`, error.message);
    } else {
      console.log(`Imported batch ${i / batchSize + 1} (${batch.length} places)`);
    }
  }

  console.log('Seed import complete.');
}

runSeed();

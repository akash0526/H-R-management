#!/usr/bin/env python3
"""
Adds cafés, restaurants, bars and street food from OpenStreetMap to YatraPulse.

The seed database (hotels.db) only has hotels and homestays, so 4 of the app's 6
categories are empty. This script fills that gap.

Data: OpenStreetMap contributors, ODbL 1.0 (attribution is shown in the app footer).
Output uses the same record shape as prepare_seed.py, so seed.ts imports it unchanged.

Usage (on a machine with internet access):
  # 1. Download the raw Overpass response once and keep it
  python3 backend/scripts/fetch_osm_food.py --save-raw backend/data/overpass-food.json
  # 2. Clean it, de-duplicate against the existing seed, and write the import file
  python3 backend/scripts/fetch_osm_food.py --from-file backend/data/overpass-food.json \
      --output backend/data/osm-food-places.json

  # Offline re-run from a saved response
  python3 backend/scripts/fetch_osm_food.py --from-file backend/data/overpass-food.json

Then dry-run and apply with the existing tooling (see backend/package.json):
  npm --prefix backend run seed:dry-run   # edit the path to osm-food-places.json
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
from collections import Counter

# Reuse the exact helpers from the hotel cleaner so both sources produce identical ids, slugs and phones.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prepare_seed import (  # noqa: E402
    PLACE_UUID_NAMESPACE,
    make_slug,
    parse_nepal_phones,
)

import uuid  # noqa: E402

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
REGIONS_TS = os.path.join(REPO_ROOT, 'backend', 'src', 'nepalRegions.ts')
DEFAULT_EXISTING = os.path.join(REPO_ROOT, 'backend', 'data', 'nepal-places-clean.json')
DEFAULT_OUTPUT = os.path.join(REPO_ROOT, 'backend', 'data', 'osm-food-places.json')

OVERPASS_ENDPOINTS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
]

OVERPASS_QUERY = """
[out:json][timeout:900];
area["ISO3166-1"="NP"][admin_level=2]->.nepal;
(
  nwr["amenity"~"^(restaurant|cafe|bar|pub|fast_food|food_court|ice_cream)$"](area.nepal);
);
out center tags;
"""

# OSM amenity -> YatraPulse category (must match VALID_CATEGORIES in backend/src/validation.ts)
AMENITY_CATEGORY = {
    'restaurant': 'restaurant',
    'cafe': 'cafe',
    'ice_cream': 'cafe',
    'bar': 'bar',
    'pub': 'bar',
    'fast_food': 'street_food',
    'food_court': 'street_food',
}

NEPAL_LAT = (26.3, 30.5)
NEPAL_LNG = (80.0, 88.3)
DUPLICATE_DISTANCE_M = 150


def load_districts() -> list[dict]:
    """Reads district centroids and provinces from the backend region directory (single source of truth)."""
    with open(REGIONS_TS, encoding='utf-8') as fh:
        text = fh.read()
    districts = []
    for m in re.finditer(
        r"\{\s*name:\s*'([^']+)',\s*province:\s*'([^']+)',[^}]*?lat:\s*([\d.]+),\s*lng:\s*([\d.]+)",
        text,
    ):
        districts.append({'name': m.group(1), 'province': m.group(2), 'lat': float(m.group(3)), 'lng': float(m.group(4))})
    if len(districts) < 77:
        raise SystemExit(f'Expected 77 districts in {REGIONS_TS}, found {len(districts)}')
    return districts


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371008.8
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def nearest_district(districts: list[dict], lat: float, lng: float) -> dict:
    return min(districts, key=lambda d: haversine_m(lat, lng, d['lat'], d['lng']))


def normalize_name(name: str) -> str:
    text = unicodedata.normalize('NFKC', name).lower()
    return re.sub(r'[^\w]+', '', text)


def has_letters(name: str) -> bool:
    return any(ch.isalpha() for ch in name)


def fetch_overpass(endpoints: list[str] = OVERPASS_ENDPOINTS) -> dict:
    body = urllib.parse.urlencode({'data': OVERPASS_QUERY}).encode('utf-8')
    last_error: Exception | None = None
    for url in endpoints:
        try:
            req = urllib.request.Request(
                url,
                data=body,
                headers={'User-Agent': 'YatraPulse-seed/1.0 (contact via repository)'},
            )
            with urllib.request.urlopen(req, timeout=900) as resp:
                return json.loads(resp.read().decode('utf-8'))
        except Exception as err:  # try the next mirror
            last_error = err
            print(f'Overpass request to {url} failed: {err}', file=sys.stderr)
    raise SystemExit(f'All Overpass endpoints failed. Last error: {last_error}')


def load_existing(path: str) -> list[dict]:
    if not path or not os.path.exists(path):
        return []
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)


def build_record(el: dict, districts: list[dict]) -> tuple[dict | None, str]:
    """Returns (record, reason). reason is 'ok' when a record is produced."""
    tags = el.get('tags') or {}
    amenity = tags.get('amenity')
    if amenity not in AMENITY_CATEGORY:
        return None, 'not_food_amenity'

    lat = el.get('lat') if el.get('lat') is not None else (el.get('center') or {}).get('lat')
    lng = el.get('lon') if el.get('lon') is not None else (el.get('center') or {}).get('lon')
    if lat is None or lng is None:
        return None, 'no_coordinates'
    lat, lng = float(lat), float(lng)
    if not (NEPAL_LAT[0] <= lat <= NEPAL_LAT[1] and NEPAL_LNG[0] <= lng <= NEPAL_LNG[1]):
        return None, 'outside_nepal'

    raw_name = (tags.get('name') or tags.get('name:en') or '').strip()
    name = re.sub(r'\s+', ' ', raw_name)[:120]
    if len(name) < 2 or not has_letters(name):
        return None, 'unnamed'

    district = nearest_district(districts, lat, lng)
    district_name = tags.get('addr:district') or district['name']
    if district_name not in {d['name'] for d in districts}:
        district_name = district['name']
    province = next((d['province'] for d in districts if d['name'] == district_name), district['province'])

    city_raw = tags.get('addr:city') or tags.get('addr:town') or tags.get('addr:village') or district_name
    city = re.sub(r'\s+', ' ', city_raw).strip()[:80] or district_name

    neighborhood = (tags.get('addr:suburb') or tags.get('addr:neighbourhood') or tags.get('addr:quarter') or '').strip()[:100] or None
    street = (tags.get('addr:street') or '').strip()
    housenumber = (tags.get('addr:housenumber') or '').strip()
    address = ' '.join(part for part in [housenumber, street] if part)[:250] or None

    phone, whatsapp = parse_nepal_phones(
        tags.get('phone') or tags.get('contact:phone'),
        tags.get('contact:mobile') or tags.get('mobile'),
        district_name,
    )

    description = (tags.get('description') or '').strip()[:600] or None

    tag_list: list[str] = []
    if tags.get('internet_access') in ('wlan', 'yes') or tags.get('wifi') in ('yes', 'free'):
        tag_list.append('fast_wifi')
    diet = (tags.get('diet:vegetarian') or '').lower()
    if diet in ('yes', 'only') or (tags.get('diet:vegan') or '').lower() in ('yes', 'only'):
        tag_list.append('veg_vegan')
    if tags.get('live_music') == 'yes':
        tag_list.append('live_music')
    if tags.get('dog') == 'yes' or tags.get('pets') == 'yes':
        tag_list.append('pet_friendly')

    osm_type = el.get('type', 'node')
    external_source_id = f"osm:{osm_type}/{el.get('id')}"
    category = AMENITY_CATEGORY[amenity]

    record = {
        'id': str(uuid.uuid5(PLACE_UUID_NAMESPACE, external_source_id)),
        'external_source_id': external_source_id,
        'name': name,
        'slug': make_slug(name, city, external_source_id),
        'category': category,
        'description': description,
        'province': province,
        'district': district_name,
        'city': city,
        'neighborhood': neighborhood,
        'address': address,
        'lat': round(lat, 6),
        'lng': round(lng, 6),
        'price_tier': 'budget' if category == 'street_food' else 'mid',
        'tags': sorted(set(tag_list)),
        'whatsapp': whatsapp,
        'phone': phone,
        'cover_image_url': None,  # OSM photos are not licence-checked; add owner photos instead
    }
    return record, 'ok'


def dedupe(records: list[dict], existing: list[dict], stats: Counter) -> list[dict]:
    """Drops records that match an existing place (same normalized name within 150 m) or an earlier record."""
    by_name: dict[str, list[tuple[float, float]]] = {}
    for place in existing:
        key = normalize_name(place.get('name', ''))
        if key:
            by_name.setdefault(key, []).append((place['lat'], place['lng']))

    kept: list[dict] = []
    for rec in records:
        key = normalize_name(rec['name'])
        candidates = by_name.get(key, [])
        if any(haversine_m(rec['lat'], rec['lng'], lat, lng) <= DUPLICATE_DISTANCE_M for lat, lng in candidates):
            stats['dropped_duplicate_of_existing'] += 1
            continue
        kept.append(rec)
        by_name.setdefault(key, []).append((rec['lat'], rec['lng']))
    return kept


def convert(payload: dict, districts: list[dict], existing: list[dict]) -> tuple[list[dict], Counter]:
    stats: Counter = Counter()
    records: list[dict] = []
    seen_ids: set[str] = set()
    for el in payload.get('elements', []):
        record, reason = build_record(el, districts)
        stats[reason] += 1
        if record is None or record['external_source_id'] in seen_ids:
            continue
        seen_ids.add(record['external_source_id'])
        records.append(record)

    kept = dedupe(records, existing, stats)
    stats['exported'] = len(kept)
    return kept, stats


def main() -> None:
    parser = argparse.ArgumentParser(description='Import OpenStreetMap cafés, restaurants, bars and street food for Nepal.')
    parser.add_argument('--from-file', help='Use a saved Overpass JSON response instead of downloading')
    parser.add_argument('--save-raw', help='Save the downloaded Overpass response to this path')
    parser.add_argument('--existing', default=DEFAULT_EXISTING, help='Existing cleaned places JSON used for de-duplication')
    parser.add_argument('--output', default=DEFAULT_OUTPUT, help='Output JSON path')
    args = parser.parse_args()

    if args.from_file:
        with open(args.from_file, encoding='utf-8') as fh:
            payload = json.load(fh)
    else:
        payload = fetch_overpass()
        if args.save_raw:
            os.makedirs(os.path.dirname(os.path.abspath(args.save_raw)), exist_ok=True)
            with open(args.save_raw, 'w', encoding='utf-8') as fh:
                json.dump(payload, fh)

    districts = load_districts()
    existing = load_existing(args.existing)
    records, stats = convert(payload, districts, existing)

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    with open(args.output, 'w', encoding='utf-8') as fh:
        json.dump(records, fh, ensure_ascii=False, indent=2)

    print('=== OpenStreetMap food & drink import ===')
    print(f'Overpass elements : {len(payload.get("elements", []))}')
    print(f'Exported          : {stats["exported"]} places -> {args.output}')
    print(f'Categories        : {dict(Counter(r["category"] for r in records))}')
    print(f'Skipped           : {dict((k, v) for k, v in stats.items() if k not in ("exported", "ok"))}')
    print(f'With phone        : {sum(1 for r in records if r["phone"])}')
    print(f'With WhatsApp     : {sum(1 for r in records if r["whatsapp"])}')
    print(f'With description  : {sum(1 for r in records if r["description"])}')


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""
Clean & transform `Seed data/database/hotels.db` into a validated YatraPulse
`places` JSON array ready for `backend/src/seed.ts` (or local dev preview).

Standard library only (Python 3). Does NOT modify `Seed data/`.

Usage examples:
  # Clean all valid Nepal hospitality records:
  python3 backend/scripts/prepare_seed.py --output backend/data/nepal-places-clean.json

  # Export only a pilot area (e.g. Rupandehi / Butwal) with verified phone/WhatsApp:
  python3 backend/scripts/prepare_seed.py --district Rupandehi --require-contact --output backend/data/rupandehi-pilot.json
"""

from __future__ import annotations

import argparse
import collections
import hashlib
import html
import json
import os
import re
import sqlite3
import sys
import uuid
from typing import Any

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DEFAULT_SQLITE_PATH = os.path.join(REPO_ROOT, 'Seed data', 'database', 'hotels.db')
DEFAULT_OUTPUT_PATH = os.path.join(REPO_ROOT, 'backend', 'data', 'nepal-places-clean.json')

# Deterministic UUIDv5 namespace so local IDs stay stable across runs
PLACE_UUID_NAMESPACE = uuid.UUID('6ba7b810-9dad-11d1-80b4-00c04fd430c8')

STUDENT_DORM_PATTERNS = re.compile(
    r'\b('
    r'boys?\s*\'?s?\s*hostel|'
    r'girls?\s*\'?s?\s*hostel|'
    r'mens?\s*hostel|'
    r'womens?\s*hostel|'
    r'ladies\s*hostel|'
    r'gents\s*hostel|'
    r'student\s*hostel|'
    r'school\s*hostel|'
    r'college\s*.*hostel|'
    r'medical\s*.*hostel|'
    r'campus\s*hostel|'
    r'kmc\s*hostel|'
    r'educational\s+hub'
    r')\b',
    re.IGNORECASE,
)

DISTRICT_NAME_CANONICAL = {
    'chitawan': 'Chitwan',
    'kapilbastu': 'Kapilvastu',
    'tanahu': 'Tanahun',
    'nawalparasi east': 'Nawalpur',
    'nawalparasi west': 'Parasi',
    'tehrathum': 'Terhathum',
    'dhanusha': 'Dhanusa',
}

DISTRICT_DEFAULT_CITY = {
    'Nuwakot': 'Bidur',
    'Nawalpur': 'Kawasoti',
    'Parasi': 'Ramgram',
    'Rukum East': 'Rukumkot',
    'Rukum West': 'Musikot',
    'Mugu': 'Rara / Gamgadhi',
    'Dhanusa': 'Janakpur',
    'Parsa': 'Birgunj',
    'Morang': 'Biratnagar',
    'Sunsari': 'Dharan',
    'Jhapa': 'Birtamode',
    'Kailali': 'Dhangadhi',
    'Kanchanpur': 'Mahendranagar',
    'Surkhet': 'Birendranagar',
    'Palpa': 'Tansen',
    'Banke': 'Nepalgunj',
    'Bardiya': 'Thakurdwara',
    'Tanahun': 'Bandipur',
    'Kavrepalanchok': 'Dhulikhel',
    'Makwanpur': 'Hetauda',
    'Dolakha': 'Charikot',
    'Lamjung': 'Besisahar',
    'Mustang': 'Jomsom',
    'Myagdi': 'Beni',
    'Parbat': 'Kushma',
    'Humla': 'Simikot',
    'Dolpa': 'Dunai',
    'Kalikot': 'Manma',
    'Saptari': 'Rajbiraj',
    'Mahottari': 'Bardibas',
    'Rautahat': 'Chandrapur',
    'Bara': 'Simara',
    'Sarlahi': 'Malangwa',
    'Panchthar': 'Phidim',
    'Sankhuwasabha': 'Khandbari',
    'Ramechhap': 'Manthali',
    'Sindhuli': 'Sindhulimadhi',
    'Arghakhanchi': 'Sandhikharka',
    'Gulmi': 'Tamghas',
}

ACRONYMS = {'ABC', 'VIP', 'KGH', 'SPA', 'BBQ', 'B&B', 'NTC', 'PVT', 'LTD', 'II', 'III'}

CITY_NORMALIZATIONS = {
    'pokhara lekhnath metropolitan city': ('Pokhara', None),
    'pokhara-lekhnath': ('Pokhara', None),
    'pokhara': ('Pokhara', None),
    'kathmandu': ('Kathmandu', None),
    'kathmandu, thamel': ('Kathmandu', 'Thamel'),
    'thamel': ('Kathmandu', 'Thamel'),
    'chabahil kathmandu': ('Kathmandu', 'Chabahil'),
    'lalitpur': ('Lalitpur', None),
    'patan': ('Lalitpur', 'Patan'),
    'bhanimanal': ('Lalitpur', 'Bhanimandal'),
    'bhaktapur': ('Bhaktapur', None),
    'chitwan': ('Chitwan', None),
    'chitawan': ('Chitwan', None),
    'sauraha': ('Sauraha', 'Sauraha'),
    'ratnanagar': ('Sauraha', 'Ratnanagar'),
    'meghauli': ('Meghauli', None),
    'butwal': ('Butwal', None),
    'tilottama': ('Tilottama', None),
    'bhairahawa': ('Bhairahawa', None),
    'siddharthanagar': ('Bhairahawa', None),
    'lumbini': ('Lumbini', None),
    'birtamod': ('Birtamode', None),
    'birtamode': ('Birtamode', None),
    'dhangadi sub metropolitan city': ('Dhangadhi', None),
    'dhangadhi': ('Dhangadhi', None),
    'rajbiraj': ('Rajbiraj', None),
    'birendranagar': ('Birendranagar', None),
}

HUB_CLEANUPS = {
    'Sauraha/Chitwan': 'Sauraha',
    'Patan/Lalitpur': 'Lalitpur',
    'Namche/Lukla': 'Namche Bazaar',
    'Manang/Annapurna Circuit': 'Manang',
    'Jomsom/Muktinath': 'Jomsom',
    'Ghorepani/Beni': 'Ghorepani',
    'Jiri/Kalinchowk': 'Charikot',
    'Nawalparasi': 'Kawasoti',
}

JUNK_DESCRIPTION_PATTERNS = [
    re.compile(r'https?://\S+\s+https?://\S+', re.IGNORECASE),
    re.compile(r'get an airbnb for every kind of trip', re.IGNORECASE),
    re.compile(r'\bwebsite\b$', re.IGNORECASE),
    re.compile(r'super-specialty healthcare hospital', re.IGNORECASE),
    re.compile(r'kidney transplants', re.IGNORECASE),
    re.compile(r'sound healing courses in nepal', re.IGNORECASE),
    re.compile(r'rooms\s*0\s*\+\s*guests\s*served', re.IGNORECASE),
    re.compile(r'check in\s+check out\s+category\s+penthouse', re.IGNORECASE),
    re.compile(r'make an enquiry\s+our rooms', re.IGNORECASE),
    re.compile(r'home\s+read\s+more\s*»', re.IGNORECASE),
]

LUXURY_BRAND_PATTERN = re.compile(
    r'\b(dwarika|marriott|aloft|hyatt|soaltee|radisson|hilton|dusit|mercure|pavilions|barahi\s+jungle|tiger\s+palace)\b',
    re.IGNORECASE,
)


def clean_name(row: sqlite3.Row) -> str | None:
    raw = (row['display_name'] or row['name_en'] or row['name'] or '').strip()
    if not raw:
        return None
    raw = html.unescape(raw)
    raw = re.sub(r'\s+', ' ', raw).strip(' -–—•|,;')
    if len(raw) < 2:
        return None

    # Fix ALL-CAPS Latin names while preserving short acronyms and Devanagari
    alpha_chars = [c for c in raw if c.isalpha() and c.isascii()]
    if len(alpha_chars) >= 5 and all(c.isupper() for c in alpha_chars):
        words = []
        for word in raw.split(' '):
            stripped = word.strip('().,&')
            if stripped in ACRONYMS:
                words.append(word)
            else:
                words.append(word.title())
        raw = ' '.join(words)

    return raw[:120]


def map_category(raw_cat: str | None, name: str) -> str:
    cat = (raw_cat or '').strip().lower()
    lower_name = name.lower()

    if cat in ('guest_house', 'hostel', 'homestay'):
        return 'homestay'
    if 'homestay' in lower_name or 'home stay' in lower_name or 'guest house' in lower_name:
        return 'homestay'
    return 'hotel'


def resolve_city_and_neighborhood(row: sqlite3.Row) -> tuple[str, str | None, str | None]:
    raw_city = (row['city'] or '').strip()
    raw_district = (row['district'] or '').strip()
    district = DISTRICT_NAME_CANONICAL.get(raw_district.lower(), raw_district)
    hub = (row['nearest_hub'] or '').strip()
    street = (row['street'] or '').strip()
    housenumber = (row['housenumber'] or '').strip()
    address_full = (row['address_full'] or '').strip()
    lat = float(row['latitude'])
    lng = float(row['longitude'])

    city: str | None = None
    neighborhood: str | None = None

    if raw_city:
        lower_city = raw_city.lower()
        if lower_city in CITY_NORMALIZATIONS:
            city, neighborhood = CITY_NORMALIZATIONS[lower_city]
        elif (
            'rural municipality' in lower_city
            or 'rural mun' in lower_city
            or 'gaunpalika' in lower_city
            or 'गाउँपालिका' in raw_city
            or 'metropolitan' in lower_city
        ):
            city = None
        else:
            city = raw_city[:80]

    # Sub-district coordinate disambiguation for major hospitality regions
    dist_lower = district.lower()
    if not city:
        if dist_lower == 'rupandehi':
            if lng < 83.35 and lat < 27.56:
                city = 'Lumbini'
            elif lat >= 27.675 and lng >= 83.40:
                city = 'Butwal'
            elif lat >= 27.65 and lng < 83.40:
                city = 'Sainamaina'
            elif 27.57 <= lat < 27.675 and lng >= 83.40:
                city = 'Tilottama'
            else:
                city = 'Bhairahawa'
        elif dist_lower == 'kaski':
            if 28.17 <= lat <= 28.27 and 83.92 <= lng <= 84.03:
                city = 'Pokhara'
                if 28.200 <= lat <= 28.225 and 83.950 <= lng <= 83.972:
                    neighborhood = neighborhood or 'Lakeside'
            elif lat > 28.35:
                city = 'Ghandruk / Annapurna'
            else:
                city = 'Pokhara'
        elif dist_lower == 'kathmandu':
            city = 'Kathmandu'
            if 27.710 <= lat <= 27.721 and 85.307 <= lng <= 85.317:
                neighborhood = neighborhood or 'Thamel'
            elif 27.718 <= lat <= 27.728 and 85.355 <= lng <= 85.368:
                neighborhood = neighborhood or 'Boudha'
            elif 27.718 <= lat <= 27.730 and 85.318 <= lng <= 85.327:
                neighborhood = neighborhood or 'Lazimpat'
        elif dist_lower == 'lalitpur':
            city = 'Lalitpur'
            if 27.675 <= lat <= 27.686 and 85.300 <= lng <= 85.313:
                neighborhood = neighborhood or 'Jhamsikhel'
        elif dist_lower in ('chitawan', 'chitwan'):
            if 27.565 <= lat <= 27.595 and 84.475 <= lng <= 84.520:
                city = 'Sauraha'
            elif lat >= 27.65:
                city = 'Bharatpur'
            elif lng < 84.30:
                city = 'Meghauli'
            else:
                city = 'Chitwan'
        elif dist_lower == 'solukhumbu':
            if 27.795 <= lat <= 27.815 and 86.700 <= lng <= 86.725:
                city = 'Namche Bazaar'
            elif 27.680 <= lat <= 27.700 and 86.720 <= lng <= 86.740:
                city = 'Lukla'
            else:
                city = 'Khumbu / Everest'
        elif dist_lower in ('bhaktapur', 'kavrepalanchok') and 27.705 <= lat <= 27.735 and 85.505 <= lng <= 85.540:
            city = 'Nagarkot'

    if not city:
        if district == 'Nuwakot' and hub == 'Nagarkot/Nuwakot':
            city = 'Bidur'
        elif hub:
            city = HUB_CLEANUPS.get(hub, hub.split('/')[0].strip())
        elif district in DISTRICT_DEFAULT_CITY:
            city = DISTRICT_DEFAULT_CITY[district]
        elif district:
            city = district
        else:
            city = 'Nepal'

    # Clean street / neighborhood / address
    clean_street = re.sub(r'\s+', ' ', street.replace(';', ', ')).strip(' ,-')
    if not neighborhood and clean_street:
        for known in ('Lakeside', 'Thamel', 'Lazimpat', 'Boudha', 'Jhamsikhel', 'Sauraha', 'Mahilawar', 'Swotha', 'Jyatha'):
            if known.lower() in clean_street.lower():
                neighborhood = known
                break

    addr_parts = []
    if clean_street:
        if housenumber and len(housenumber) <= 20 and '+' not in housenumber:
            addr_parts.append(f'{clean_street} {housenumber}')
        else:
            addr_parts.append(clean_street)
    elif address_full:
        addr_parts.append(re.sub(r'\s+', ' ', address_full).strip())

    address = ', '.join(addr_parts)[:250] if addr_parts else None
    return city[:80], (neighborhood[:100] if neighborhood else None), address


# Official Nepal Telecom STD area codes across all 77 districts
DISTRICT_AREA_CODES = {
    # Bagmati
    'kathmandu': '1', 'lalitpur': '1', 'bhaktapur': '1',
    'rasuwa': '10', 'dhading': '10', 'nuwakot': '10',
    'kavrepalanchok': '11', 'sindhupalchok': '11',
    'sindhuli': '47', 'ramechhap': '48', 'dolakha': '49',
    'chitwan': '56', 'chitawan': '56', 'makwanpur': '57',
    # Koshi
    'morang': '21', 'jhapa': '23', 'taplejung': '24', 'panchthar': '24',
    'sunsari': '25', 'terhathum': '26', 'tehrathum': '26', 'dhankuta': '26',
    'ilam': '27', 'bhojpur': '29', 'sankhuwasabha': '29',
    'udayapur': '35', 'khotang': '36', 'okhaldhunga': '36', 'solukhumbu': '38',
    # Madhesh
    'saptari': '31', 'siraha': '33', 'dhanusa': '41', 'dhanusha': '41',
    'mahottari': '44', 'sarlahi': '46', 'parsa': '51', 'bara': '53', 'rautahat': '55',
    # Gandaki
    'kaski': '61', 'syangja': '63', 'gorkha': '64', 'tanahun': '65', 'tanahu': '65',
    'lamjung': '66', 'manang': '66', 'parbat': '67', 'baglung': '68',
    'myagdi': '69', 'mustang': '69', 'nawalpur': '78', 'nawalparasi east': '78',
    # Lumbini
    'rupandehi': '71', 'palpa': '75', 'kapilvastu': '76', 'kapilbastu': '76',
    'arghakhanchi': '77', 'parasi': '78', 'nawalparasi west': '78', 'gulmi': '79',
    'banke': '81', 'dang': '82', 'bardiya': '84',
    'pyuthan': '86', 'rolpa': '86', 'rukum east': '88',
    # Karnali
    'surkhet': '83', 'jumla': '87', 'kalikot': '87', 'mugu': '87',
    'dolpa': '87', 'humla': '87', 'salyan': '88', 'rukum west': '88',
    'dailekh': '89', 'jajarkot': '89',
    # Sudurpashchim
    'kailali': '91', 'bajhang': '92', 'darchula': '93', 'doti': '94',
    'baitadi': '95', 'dadeldhura': '96', 'achham': '97', 'bajura': '97', 'kanchanpur': '99',
}


def parse_nepal_phones(
    raw_phone: str | None, raw_mobile: str | None, district: str = ''
) -> tuple[str | None, str | None]:
    """
    Returns (phone, whatsapp).
    - `whatsapp` is ONLY populated when a valid 10-digit Nepal mobile (98... / 97...) is present.
    - `phone` holds the primary normalized mobile or landline number.
    """
    combined = []
    for source in (raw_mobile, raw_phone):
        if not source:
            continue
        for token in re.split(r'[;,/|\n]+', str(source)):
            token = token.strip()
            if token:
                combined.append(token)

    normalized_mobiles: list[str] = []
    normalized_landlines: list[str] = []
    area_code = DISTRICT_AREA_CODES.get((district or '').strip().lower())

    for token in combined:
        # Fix common typo like '9+977984-5065547'
        token = re.sub(r'^\d\+(977)', r'+\1', token)
        digits = re.sub(r'\D', '', token)
        if not digits:
            continue

        if digits.startswith('00977'):
            digits = digits[5:]
        elif digits.startswith('977') and len(digits) >= 11:
            digits = digits[3:]

        # Strip trunk '0' even when it appeared right after +977 (e.g. +977071540175)
        if digits.startswith('0') and len(digits) in (9, 10, 11):
            digits = digits[1:]

        # Nepal mobile: 10 digits starting with 98 or 97 (or 96)
        if len(digits) == 10 and digits[:2] in ('98', '97', '96'):
            formatted = f'+977 {digits}'
            if formatted not in normalized_mobiles:
                normalized_mobiles.append(formatted)
        # Kathmandu Valley landline: 1 + 7 digits (8 digits total)
        elif len(digits) == 8 and digits.startswith('1'):
            formatted = f'+977 1-{digits[1:]}'
            if formatted not in normalized_landlines:
                normalized_landlines.append(formatted)
        # Regional Nepal landline: 2-digit area code + 6 digits (8 digits total)
        elif len(digits) == 8 and digits[:2] in (
            '10', '11', '21', '23', '24', '25', '26', '27', '29', '31', '33', '35', '36', '38',
            '41', '44', '46', '47', '48', '49', '51', '53', '55', '56', '57',
            '61', '63', '64', '65', '66', '67', '68', '69',
            '71', '75', '76', '77', '78', '79', '81', '82', '83', '84', '86', '87', '88', '89',
            '91', '92', '93', '94', '95', '96', '97', '99'
        ):
            formatted = f'+977 {digits[:2]}-{digits[2:]}'
            if formatted not in normalized_landlines:
                normalized_landlines.append(formatted)
        # Local 7-digit Kathmandu Valley landline missing '01'
        elif len(digits) == 7 and area_code == '1' and digits[0] in ('4', '5'):
            formatted = f'+977 1-{digits}'
            if formatted not in normalized_landlines:
                normalized_landlines.append(formatted)
        # Local 6-digit regional landline missing 2-digit district area code
        elif len(digits) == 6 and area_code and area_code != '1' and digits[0] in ('4', '5', '6'):
            formatted = f'+977 {area_code}-{digits}'
            if formatted not in normalized_landlines:
                normalized_landlines.append(formatted)

    whatsapp = normalized_mobiles[0] if normalized_mobiles else None
    phone = (
        normalized_landlines[0]
        if normalized_landlines
        else (normalized_mobiles[0] if normalized_mobiles else None)
    )
    return phone, whatsapp


def clean_description(raw_desc: str | None, district: str, city: str) -> str | None:
    if not raw_desc:
        return None
    text = html.unescape(raw_desc).strip()
    text = re.sub(r'^>+\s*', '', text)
    text = re.sub(r'\s*\[….*$', '…', text)
    text = re.sub(r'\s+', ' ', text).strip()

    if len(text) < 25:
        return None
    if text.startswith('http://') or text.startswith('https://'):
        return None

    for pat in JUNK_DESCRIPTION_PATTERNS:
        if pat.search(text):
            return None

    # Guard against scraped wrong-hotel descriptions (e.g. Nagarkot copy on a Kaski hotel)
    lower_desc = text.lower()
    dist_lower = (district or '').lower()
    if 'nagarkot' in lower_desc and dist_lower not in ('bhaktapur', 'kavrepalanchok', 'kathmandu'):
        return None
    if 'chitwan national park' in lower_desc and dist_lower not in ('chitawan', 'chitwan', 'nawalparasi east'):
        return None

    return text[:600]


def derive_tags(row: sqlite3.Row, description: str | None) -> list[str]:
    tags: list[str] = []
    internet = (row['internet_access'] or '').strip().lower()
    if internet in ('wlan', 'yes', 'wired'):
        tags.append('fast_wifi')

    lower_desc = (description or '').lower()
    if row['is_trekking_lodge'] == 1 or any(
        kw in lower_desc
        for kw in ('himalayan view', 'mountain view', 'mountain-facing', 'annapurna view', 'everest view', 'fishtail')
    ):
        tags.append('mountain_view')

    if 'vegan' in lower_desc or 'vegetarian' in lower_desc or 'ayurveda' in lower_desc:
        tags.append('veg_vegan')

    return tags


def derive_price_tier(row: sqlite3.Row, name: str, raw_cat: str | None) -> str:
    stars_raw = row['stars']
    stars = 0
    if stars_raw is not None:
        try:
            stars = int(float(str(stars_raw)))
        except ValueError:
            stars = 0

    if stars >= 4 or LUXURY_BRAND_PATTERN.search(name):
        return 'luxury'
    if (raw_cat or '').lower() in ('hostel', 'guest_house') or stars in (1, 2):
        return 'budget'
    return 'mid'


def make_slug(name: str, city: str, external_source_id: str) -> str:
    base = re.sub(r'[^a-z0-9]+', '-', f'{name}-{city}'.lower()).strip('-')[:76] or 'place'
    short_hash = hashlib.sha1(external_source_id.encode('utf-8')).hexdigest()[:6]
    return f'{base}-{short_hash}'


def load_safe_wikimedia_photos(conn: sqlite3.Connection) -> dict[int, str]:
    """
    Only return photos with confirmed free licenses (CC0 / CC BY*) where:
    1) the hotel record has an explicit Wikidata QID, AND
    2) the photo URL is unique in the photos table (rejecting generic keyword fallback images).
    """
    cur = conn.cursor()
    rows = cur.execute(
        """
        SELECT p.hotel_id, p.source_url, p.license, h.wikidata_qid
        FROM photos p
        JOIN hotels h ON h.hotel_id = p.hotel_id
        WHERE (p.license LIKE 'CC0%' OR p.license LIKE 'CC BY%' OR p.license LIKE 'CC-BY%')
          AND h.wikidata_qid IS NOT NULL
          AND TRIM(h.wikidata_qid) <> ''
          AND p.source_url IN (
            SELECT source_url FROM photos WHERE source_url IS NOT NULL GROUP BY source_url HAVING COUNT(*) = 1
          )
        """
    ).fetchall()

    safe_map: dict[int, str] = {}
    for hotel_id, source_url, _license, _qid in rows:
        if source_url and str(source_url).startswith('https://'):
            safe_map[int(hotel_id)] = str(source_url)
    return safe_map


def main() -> None:
    parser = argparse.ArgumentParser(description='Clean Nepal hotels.db into YatraPulse places JSON.')
    parser.add_argument('--sqlite', default=DEFAULT_SQLITE_PATH, help='Path to hotels.db')
    parser.add_argument('--output', default=DEFAULT_OUTPUT_PATH, help='Output JSON path')
    parser.add_argument(
        '--province',
        default='',
        help='Optional comma-separated province filter (e.g. Koshi,Karnali,Sudurpashchim)',
    )
    parser.add_argument(
        '--district',
        default='',
        help='Optional comma-separated district filter (e.g. Rupandehi,Kaski,Ilam)',
    )
    parser.add_argument(
        '--city',
        default='',
        help='Optional comma-separated resolved city filter (e.g. Butwal,Pokhara)',
    )
    parser.add_argument(
        '--require-contact',
        action='store_true',
        help='Only include listings that have a valid normalized phone or WhatsApp number',
    )
    parser.add_argument('--limit', type=int, default=0, help='Optional max records to export')
    args = parser.parse_args()

    if not os.path.exists(args.sqlite):
        print(f'Error: SQLite file not found at {args.sqlite}', file=sys.stderr)
        sys.exit(1)

    province_filter = {
        p.strip().lower() for p in args.province.split(',') if p.strip()
    }
    district_filter = {
        DISTRICT_NAME_CANONICAL.get(d.strip().lower(), d.strip()).lower()
        for d in args.district.split(',')
        if d.strip()
    }
    city_filter = {
        c.strip().lower() for c in args.city.split(',') if c.strip()
    }

    conn = sqlite3.connect(args.sqlite)
    conn.row_factory = sqlite3.Row
    safe_photos = load_safe_wikimedia_photos(conn)

    rows = conn.execute('SELECT * FROM hotels ORDER BY hotel_id ASC').fetchall()

    stats = collections.Counter()
    city_counts = collections.Counter()
    cat_counts = collections.Counter()
    prov_counts = collections.Counter()
    seen_slugs: set[str] = set()
    exported: list[dict[str, Any]] = []

    for row in rows:
        stats['total_raw'] += 1

        raw_prov = (row['province'] or '').strip()
        raw_dist = (row['district'] or '').strip()
        canonical_dist = DISTRICT_NAME_CANONICAL.get(raw_dist.lower(), raw_dist)

        if province_filter and raw_prov.lower() not in province_filter:
            stats['filtered_out_province'] += 1
            continue

        if district_filter and canonical_dist.lower() not in district_filter:
            stats['filtered_out_district'] += 1
            continue

        name = clean_name(row)
        if not name:
            stats['dropped_unnamed'] += 1
            continue

        if STUDENT_DORM_PATTERNS.search(name):
            stats['dropped_student_dorm'] += 1
            continue

        try:
            lat = round(float(row['latitude']), 6)
            lng = round(float(row['longitude']), 6)
        except (TypeError, ValueError):
            stats['dropped_bad_coords'] += 1
            continue

        if not (26.3 <= lat <= 30.5 and 80.0 <= lng <= 88.3):
            stats['dropped_outside_nepal'] += 1
            continue

        city, neighborhood, address = resolve_city_and_neighborhood(row)
        if city_filter and city.lower() not in city_filter:
            stats['filtered_out_city'] += 1
            continue

        phone, whatsapp = parse_nepal_phones(row['phone'], row['mobile'], canonical_dist)
        if args.require_contact and not (phone or whatsapp):
            stats['filtered_out_no_contact'] += 1
            continue

        osm_type = (row['osm_type'] or '').strip()
        osm_id = row['osm_id']
        external_source_id = (
            f'osm:{osm_type}/{osm_id}'
            if osm_type and osm_id is not None
            else f'nepal_hotels_db:{row["hotel_id"]}'
        )

        slug = make_slug(name, city, external_source_id)
        if slug in seen_slugs:
            stats['dropped_duplicate_slug'] += 1
            continue
        seen_slugs.add(slug)

        category = map_category(row['category'], name)
        description = clean_description(row['description'], canonical_dist, city)
        tags = derive_tags(row, description)
        price_tier = derive_price_tier(row, name, row['category'])
        cover_image_url = safe_photos.get(int(row['hotel_id']))

        deterministic_id = str(uuid.uuid5(PLACE_UUID_NAMESPACE, external_source_id))

        record = {
            'id': deterministic_id,
            'external_source_id': external_source_id,
            'name': name,
            'slug': slug,
            'category': category,
            'description': description,
            'province': raw_prov or None,
            'district': canonical_dist or None,
            'city': city,
            'neighborhood': neighborhood,
            'address': address,
            'lat': lat,
            'lng': lng,
            'price_tier': price_tier,
            'tags': tags,
            'whatsapp': whatsapp,
            'phone': phone,
            'cover_image_url': cover_image_url,
        }
        exported.append(record)
        cat_counts[category] += 1
        prov_counts[raw_prov or 'Unknown'] += 1
        city_counts[city] += 1
        if phone:
            stats['with_phone'] += 1
        if whatsapp:
            stats['with_whatsapp'] += 1
        if description:
            stats['with_clean_description'] += 1
        if cover_image_url:
            stats['with_safe_photo'] += 1

        if args.limit and len(exported) >= args.limit:
            break

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    with open(args.output, 'w', encoding='utf-8') as f:
        json.dump(exported, f, ensure_ascii=False, indent=2)

    print(f'=== YatraPulse Seed Preparation Summary ===')
    print(f'Source SQLite : {args.sqlite}')
    print(f'Output JSON   : {args.output}')
    print(f'Raw rows read : {stats["total_raw"]}')
    print(f'Dropped       : {stats["dropped_unnamed"]} unnamed, {stats["dropped_student_dorm"]} student dorms, {stats["dropped_outside_nepal"]} outside-Nepal')
    if district_filter or city_filter or args.require_contact:
        print(
            f'Filtered out  : {stats["filtered_out_district"]} district, '
            f'{stats["filtered_out_city"]} city, '
            f'{stats["filtered_out_no_contact"]} without phone/WhatsApp'
        )
    print(f'Exported      : {len(exported)} clean hospitality places across all provinces')
    print(f'Provinces     : {dict(prov_counts)}')
    print(f'Categories    : {dict(cat_counts)}')
    print(f'Contacts      : {stats["with_phone"]} with phone, {stats["with_whatsapp"]} with mobile WhatsApp')
    print(f'Rich fields   : {stats["with_clean_description"]} clean descriptions, {stats["with_safe_photo"]} license-safe Wikimedia photos')
    print(f'Top 12 cities : {city_counts.most_common(12)}')


if __name__ == '__main__':
    main()

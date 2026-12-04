# Database export — Nepal Hotels

All data from `data/final.json` (8,281 accommodation records) repackaged for direct import
into your database. This folder is the **database** half of the `deliverable/` package —
the photo files live in the sibling folder `../photos/`. Pick ONE of the three import options below.

## Files

| File | Use it for |
|---|---|
| `hotels_dump.sql` | MySQL / MariaDB / PostgreSQL — schema + all data in one file |
| `hotels.db` | SQLite — zero setup, open directly with any SQLite client / Python / DB Browser |
| `csv/hotels.csv` | 8,281 rows, one per hotel |
| `csv/photos.csv` | 223 photo references (one row per photo, links via `hotel_id`) |
| `csv/districts.csv`, `csv/provinces.csv` | Lookup tables with per-area hotel counts |

## Schema (4 tables)

```
provinces  (province_id PK, name, hotel_count)
districts  (district_id PK, name, pcode, province_id FK, hotel_count)
hotels     (hotel_id PK, ... 50 columns ... district_id FK, province_id FK)
photos     (photo_id PK, hotel_id FK, file_path, file_name, source_url,
            page_url, author, license, photo_source, verified, downloaded)
```

- `hotels.hotel_id` is a stable surrogate key (1–8281). Use it to join `photos`.
- `photos.file_path` is the local path under `../photos/`. The 59 photos with
  `photo_source='Web image search'` are already downloaded there; for the rest,
  run `../photos/download_photos.py` on your machine first. Keep this string in
  your DB; after downloading, upload the `photos/` folder to wherever you host
  images and prefix `file_path` with your base URL.
- Flags (`is_known_brand`, `is_trekking_lodge`, `is_urban_market`, `bookable_online`,
  `verified`, `downloaded`) are integers 0/1.
- Empty fields are stored as proper `NULL`.

## Import

**MySQL / MariaDB**
```bash
mysql --default-character-set=utf8mb4 -u USER -p YOURDB < hotels_dump.sql
```

**PostgreSQL**
```bash
psql -d YOURDB -f hotels_dump.sql
```

**SQLite** — nothing to import, just use it:
```bash
sqlite3 hotels.db "SELECT name, district, phone FROM hotels WHERE district='Kaski' LIMIT 5;"
```

**CSV import** — import `csv/hotels.csv` first, then `csv/photos.csv` (foreign key order).

## Example queries

```sql
-- hotels with contact info in Pokhara (Kaski)
SELECT name, phone, email FROM hotels WHERE district='Kaski' AND (phone IS NOT NULL OR email IS NOT NULL);

-- hotels that have a photo
SELECT h.hotel_id, h.name, p.file_path, p.license
FROM hotels h JOIN photos p ON p.hotel_id = h.hotel_id;

-- per-district counts
SELECT d.name, d.hotel_count FROM districts d JOIN provinces p USING (province_id) ORDER BY d.hotel_count DESC;
```

## Attribution

Data © OpenStreetMap contributors (ODbL 1.0), plus Wikidata (CC0), Wikimedia Commons,
and hotel websites. Keep a visible credit in your app. Photo licences are per-row in the
`photos` table — most are `© hotel website – permission required`; get consent before
publishing those images.

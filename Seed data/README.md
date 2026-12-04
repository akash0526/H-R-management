# Nepal Hotels — final package

Two self-contained folders. Take them separately — nothing else in the repo is needed.

## 📁 `database/` — for your DB

Everything to import **8,281 hotels + 223 photo references** into your database:

- `hotels_dump.sql` — schema + data, one file (MySQL / MariaDB / PostgreSQL)
- `hotels.db` — ready-to-use SQLite
- `csv/` — per-table CSVs (`hotels`, `photos`, `districts`, `provinces`)
- `README.md` — schema diagram, import commands, example queries

## 📁 `photos/` — the photo files

- District folders (`kathmandu/`, `kaski/`, …) with the **59 photos already downloaded**
- `photo_map.csv` — `hotel_id` ↔ file ↔ source page ↔ licence, all 223 rows
- `download_photos.py` — run on your machine to fetch the remaining 164 URL-only photos
  (resume-safe, skips files already present)
- `README.md` — details, licensing notes, how to move photos to your own location

The two halves join on `hotels.hotel_id = photos.hotel_id`, and `photos.file_path`
is the photo's path relative to this `photos/` folder.

Data © OpenStreetMap contributors (ODbL 1.0) + Wikidata (CC0) + Wikimedia Commons.
Photo licences are per-row in `photo_map.csv` / the `photos` table.

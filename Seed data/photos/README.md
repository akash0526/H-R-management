# Photos — how to get the actual image files

The database export's `photos` table references **223 photos** in two groups:

| Group | Count | Status |
|---|---|---|
| **Web image search** (`photo_source = 'Web image search'`) | 59 | **Already downloaded** — the image files are in the district folders below, ready to use |
| Original set (hotel websites / Wikimedia / OSM image tags) | 164 | Not downloaded yet — the build environment has no outbound access to hotel websites. Run the downloader on your machine (below) |

```bash
cd deliverable/photos
python3 download_photos.py            # fetches the remaining 164 (a few minutes)
python3 download_photos.py --limit 5  # optional: test run first
```

The downloader is resume-safe: it skips the 59 files already present and only
fetches what's missing. No dependencies — standard Python 3 only.

## Layout

```
photos/
├── photo_map.csv              ← hotel_id ↔ file ↔ source URL ↔ licence (master mapping, 223 rows)
├── download_photos.py         ← the downloader (resume-safe, re-runnable)
├── download_report.csv        ← created after a run: ok/failed per photo
├── kathmandu/
│   ├── 000156-radisson-hotel-kathmandu.jpg      ← already downloaded
│   ├── 000162-hilton-kathmandu.jpg              ← already downloaded
│   └── ...
├── kaski/
│   └── 000698-hotel-yeti.jpg
└── ... one folder per district
```

File names are `HOTELID-hotel-name-slug.ext`, so every file maps 1:1 to
`photos.hotel_id` / `hotels.hotel_id` in the database export, and `file_path`
(relative path like `kathmandu/000156-radisson-hotel-kathmandu.jpg`) is exactly
what's stored in the `photos` table.

## Moving them to a different location

Upload the district folders anywhere (your server, S3, CDN…). Then either:

- store a base URL in your app config and serve `BASE_URL + file_path`, or
- run one UPDATE: `UPDATE photos SET file_path = 'https://cdn.example.com/photos/' || file_path;`
  (MySQL: use `CONCAT()` instead of `||`.)

## How the 59 web-search photos were verified

Each was matched by hotel name + city/district via web image search, and accepted
only when the result page was specifically about that hotel (official site,
Hotel Association Nepal, or the hotel's own TripAdvisor/Booking/Hotels.com page).
Lookalike names were rejected (e.g. "Grand Hotel Kathmandu" ≠ "Kathmandu Grand
Hotel"; "Fish Tail Lodge" ≠ "Hotel Fishtail Villa"; generic Namche photos for
"Everest Sherpa Resort"). All are marked `verified = 0` anyway — spot-check
before publishing; a few may still show a room/restaurant instead of the facade.

## Notes

- The downloader verifies each response is a real image (Content-Type + size check)
  and retries failed URLs once. Failures are usually dead hotel sites —
  `photo_map.csv` has `page_url` for manual grabs.
- **Licences**: see the `license` column. The 59 web-search photos are marked
  `unknown - verify before publishing`; most of the original set are
  `© hotel website – permission required`. Get consent (or a link-back agreement)
  before showing them publicly. The 5 Wikimedia Commons photos carry free licences
  with attribution in `author` / `license`.
- 223 of 8,281 hotels now have photos. To go further: claim-your-listing flow,
  Google Places photos, or continue the same search process down the priority
  queue (`data/_priority_queue.json` — named hotels ranked by commercial value).

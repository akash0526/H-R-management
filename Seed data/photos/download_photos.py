#!/usr/bin/env python3
"""
Download all hotel photos listed in photo_map.csv.

Run this on YOUR machine (the build sandbox has no outbound access to hotel
websites). Standard library only - no pip install needed.

    python3 download_photos.py                # download everything
    python3 download_photos.py --limit 10     # test with 10 files first

Photos land in district sub-folders next to this script, using the exact
file_path values stored in the `photos` database table, e.g.
    photos/kathmandu/000019-shangri-la-boutique-hotel.jpg

Safe to re-run: existing files are skipped (resume). A download_report.csv
is written with ok/failed per photo. Failed URLs are usually dead hotel
websites - re-run later or grab them manually from page_url in photo_map.csv.
"""
import csv, os, sys, time, argparse, urllib.request, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) NepalHotelApp/1.0 (photo archive)'}
MIN_BYTES = 4096  # reject tiny placeholders / error pages

def fetch(url, timeout, retries):
    last = ''
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                ctype = (r.headers.get('Content-Type') or '').lower()
                data = r.read()
            if 'image' not in ctype:
                return None, f'not an image (Content-Type: {ctype or "?"})'
            if len(data) < MIN_BYTES:
                return None, f'too small ({len(data)} bytes)'
            return data, ''
        except Exception as e:
            last = f'{type(e).__name__}: {e}'
            if attempt < retries: time.sleep(2)
    return None, last[:150]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0, help='download at most N photos')
    ap.add_argument('--timeout', type=int, default=30)
    ap.add_argument('--retries', type=int, default=1)
    ap.add_argument('--force', action='store_true', help='re-download existing files')
    args = ap.parse_args()

    rows = list(csv.DictReader(open(os.path.join(HERE, 'photo_map.csv'), encoding='utf-8-sig')))
    todo = rows[:args.limit] if args.limit else rows
    ok = skip = fail = 0
    report = []
    for i, row in enumerate(todo, 1):
        rel = row['file_path']
        dest = os.path.join(HERE, rel)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        if os.path.exists(dest) and os.path.getsize(dest) >= MIN_BYTES and not args.force:
            skip += 1
            report.append({**row, 'status': 'skipped (already downloaded)', 'bytes': os.path.getsize(dest)})
            continue
        data, err = fetch(row['source_url'], args.timeout, args.retries)
        if data:
            with open(dest, 'wb') as f: f.write(data)
            ok += 1; status, size = 'ok', len(data)
        else:
            fail += 1; status, size = f'FAILED: {err}', ''
        report.append({**row, 'status': status, 'bytes': size})
        print(f'[{i}/{len(todo)}] {status:<40} {rel}')
    with open(os.path.join(HERE, 'download_report.csv'), 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.DictWriter(f, fieldnames=list(report[0].keys())); w.writeheader(); w.writerows(report)
    print(f'\nDone. ok={ok} skipped={skip} failed={fail}  (report: download_report.csv)')
    if fail:
        print('Tip: failed URLs are often dead hotel sites. photo_map.csv has page_url for manual grabs.')

if __name__ == '__main__':
    main()

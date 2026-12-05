"""Offline tests for scripts/fetch_osm_food.py. Run with: python3 -m unittest discover -s tests -p 'test_*.py'"""

import json
import os
import sys
import unittest
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'scripts'))

import fetch_osm_food as osm  # noqa: E402

FIXTURE = os.path.join(HERE, 'fixtures', 'overpass-food-sample.json')


class FetchOsmFoodTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(FIXTURE, encoding='utf-8') as fh:
            cls.payload = json.load(fh)
        cls.districts = osm.load_districts()

    def convert(self, existing=None):
        return osm.convert(self.payload, self.districts, existing or [])

    def test_loads_all_77_districts_with_provinces(self):
        self.assertEqual(len(self.districts), 77)
        self.assertTrue(all(d['province'] for d in self.districts))

    def test_maps_amenities_to_app_categories_and_skips_bad_elements(self):
        records, stats = self.convert()
        by_name = {r['name']: r for r in records}
        self.assertEqual(by_name['Butwal Brew House']['category'], 'cafe')
        self.assertEqual(by_name['Thamel Momo Corner']['category'], 'restaurant')
        self.assertEqual(by_name['Lakeside Sizzler']['category'], 'street_food')
        self.assertEqual(by_name['Gallery Bar']['category'], 'bar')
        self.assertNotIn('Nowhere Cafe', by_name)  # outside Nepal
        self.assertNotIn('Not Food Amenity', by_name)  # not a food amenity
        self.assertEqual(stats['outside_nepal'], 1)
        self.assertEqual(stats['unnamed'], 1)
        self.assertEqual(stats['not_food_amenity'], 1)

    def test_duplicate_elements_are_imported_once(self):
        records, _ = self.convert()
        self.assertEqual(sum(1 for r in records if r['name'] == 'Butwal Brew House'), 1)

    def test_assigns_district_province_city_and_contact(self):
        records, _ = self.convert()
        butwal = next(r for r in records if r['name'] == 'Butwal Brew House')
        self.assertEqual(butwal['district'], 'Rupandehi')
        self.assertEqual(butwal['province'], 'Lumbini')
        self.assertEqual(butwal['city'], 'Butwal')
        self.assertEqual(butwal['address'], '12 Bhairahawa Road')
        self.assertEqual(butwal['whatsapp'], '+977 9841560281')
        self.assertIn('fast_wifi', butwal['tags'])
        self.assertIn('veg_vegan', butwal['tags'])
        self.assertIsNone(butwal['cover_image_url'])

    def test_landline_phone_is_kept_without_whatsapp(self):
        records, _ = self.convert()
        momo = next(r for r in records if r['name'] == 'Thamel Momo Corner')
        self.assertIsNone(momo['whatsapp'])
        self.assertTrue(momo['phone'])

    def test_ids_are_deterministic_and_slugs_valid(self):
        first, _ = self.convert()
        second, _ = self.convert()
        self.assertEqual([r['id'] for r in first], [r['id'] for r in second])
        for r in first:
            self.assertRegex(r['slug'], r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
            self.assertTrue(r['external_source_id'].startswith('osm:'))

    def test_drops_places_that_already_exist_nearby_with_the_same_name(self):
        existing = [{'name': 'butwal brew house!', 'lat': 27.70062, 'lng': 83.44842}]
        records, stats = self.convert(existing)
        self.assertNotIn('Butwal Brew House', {r['name'] for r in records})
        self.assertEqual(stats['dropped_duplicate_of_existing'], 1)

    def test_same_name_far_away_is_kept(self):
        existing = [{'name': 'Butwal Brew House', 'lat': 27.0, 'lng': 85.0}]
        records, _ = self.convert(existing)
        self.assertIn('Butwal Brew House', {r['name'] for r in records})


if __name__ == '__main__':
    unittest.main()

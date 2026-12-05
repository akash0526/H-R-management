const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  isUuid,
  isValidSlug,
  parseCoordinates,
  parseBoundedInt,
  sanitizePhone,
  validateHttpsUrl,
  validateMediaUrls,
  validateTags,
  slugifyPlaceName,
  normalizePlaceName,
} = require('../dist/validation');

test('validation helpers enforce strict bounds and reject unsafe inputs', () => {
  assert.equal(isUuid('11111111-1111-4111-8111-111111111111'), true);
  assert.equal(isUuid('not-a-uuid'), false);

  assert.equal(isValidSlug('himalayan-java-lakeside-1a2b'), true);
  assert.equal(isValidSlug('../admin'), false);
  assert.equal(isValidSlug('UPPERCASE-SLUG'), false);

  assert.deepEqual(parseCoordinates('27.7006', '83.4484'), { lat: 27.7006, lng: 83.4484 });
  assert.equal(parseCoordinates('95', '83.4'), null);
  assert.equal(parseCoordinates('27.7', 'NaN'), null);
  assert.equal(parseCoordinates(Infinity, 83), null);

  assert.equal(parseBoundedInt(undefined, 20, 1, 50), 20);
  assert.equal(parseBoundedInt('999', 20, 1, 50), 50);
  assert.equal(parseBoundedInt('-5', 0, 0, 10000), 0);
  assert.equal(parseBoundedInt('abc', 20, 1, 50), null);

  assert.equal(sanitizePhone('+977 9841234567', true).ok, true);
  assert.equal(sanitizePhone('123', true).ok, false);
  assert.equal(sanitizePhone('<script>alert(1)</script>', true).ok, false);

  assert.equal(validateHttpsUrl('https://cdn.example.com/photo.webp').ok, true);
  assert.equal(validateHttpsUrl('http://insecure.example.com/photo.webp').ok, false);
  assert.equal(validateHttpsUrl('javascript:alert(1)').ok, false);

  assert.equal(
    validateMediaUrls([
      'https://a.com/1.webp',
      'https://a.com/2.webp',
      'https://a.com/3.webp',
      'https://a.com/4.webp',
      'https://a.com/5.webp',
    ]).ok,
    false
  );

  const tagsOk = validateTags(['fast_wifi', 'power_backup', 'fast_wifi']);
  assert.equal(tagsOk.ok, true);
  assert.deepEqual(tagsOk.value, ['fast_wifi', 'power_backup']);
  assert.equal(validateTags(['unknown_tag']).ok, false);

  const slug = slugifyPlaceName('Café Soma & Bakery!', 'abc123');
  assert.equal(slug, 'cafe-soma-bakery-abc123');
});

test('slugs never end with a dangling hyphen and never come out empty', () => {
  const long = 'x'.repeat(79) + ' y';
  const slug = slugifyPlaceName(long, 'abc123');
  assert.equal(isValidSlug(slug), true, slug);
  assert.equal(slugifyPlaceName('Café Soma & Bakery!', 'abc123'), 'cafe-soma-bakery-abc123');
  assert.equal(slugifyPlaceName('साेरुप निवास', 'abc123', 'Butwal'), 'butwal-abc123');
  assert.equal(slugifyPlaceName('साेरुप निवास', 'abc123'), 'place-abc123');
});

test('duplicate names normalise case, spacing and punctuation', () => {
  assert.equal(normalizePlaceName('Himalayan  Java, Lakeside!'), normalizePlaceName('himalayan java lakeside'));
});

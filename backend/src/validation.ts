import crypto from 'crypto';

export const VALID_CATEGORIES = [
  'hotel',
  'homestay',
  'cafe',
  'restaurant',
  'bar',
  'street_food',
] as const;

export const VALID_PRICE_TIERS = ['budget', 'mid', 'luxury'] as const;
export const VALID_POST_TYPES = ['update', 'special', 'event', 'vibe'] as const;
export const VALID_CLAIM_ROLES = ['owner', 'manager'] as const;
export const VALID_REPORT_STATUSES = ['open', 'resolved'] as const;

export const VALID_TAGS = [
  'fast_wifi',
  'power_backup',
  'mountain_view',
  'veg_vegan',
  'hot_shower',
  'bag_storage',
  'live_music',
  'pet_friendly',
] as const;

export type PlaceCategory = (typeof VALID_CATEGORIES)[number];
export type PriceTier = (typeof VALID_PRICE_TIERS)[number];
export type PostType = (typeof VALID_POST_TYPES)[number];
export type ClaimRole = (typeof VALID_CLAIM_ROLES)[number];
export type ReportStatus = (typeof VALID_REPORT_STATUSES)[number];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PHONE_REGEX = /^[+\d\s().,/-]{6,35}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isValidSlug(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= 140 &&
    SLUG_REGEX.test(value)
  );
}

export function isOneOf<T extends readonly string[]>(
  value: unknown,
  allowed: T
): value is T[number] {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

export function parseCoordinates(
  latRaw: unknown,
  lngRaw: unknown
): { lat: number; lng: number } | null {
  const lat = typeof latRaw === 'number' ? latRaw : parseFloat(String(latRaw ?? ''));
  const lng = typeof lngRaw === 'number' ? lngRaw : parseFloat(String(lngRaw ?? ''));

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }
  return { lat, lng };
}

export function parseBoundedInt(
  raw: unknown,
  defaultValue: number,
  min: number,
  max: number
): number | null {
  if (raw === undefined || raw === null || raw === '') {
    return defaultValue;
  }
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isInteger(parsed)) {
    return null;
  }
  return Math.min(Math.max(parsed, min), max);
}

export function sanitizeOptionalText(
  raw: unknown,
  maxLength: number
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Expected a text value.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  if (trimmed.length > maxLength) {
    return { ok: false, error: `Text exceeds maximum length of ${maxLength} characters.` };
  }
  return { ok: true, value: trimmed };
}

export function sanitizeRequiredText(
  raw: unknown,
  fieldName: string,
  maxLength: number
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, error: `${fieldName} is required.` };
  }
  const trimmed = raw.trim();
  if (trimmed.length > maxLength) {
    return { ok: false, error: `${fieldName} must be ${maxLength} characters or fewer.` };
  }
  return { ok: true, value: trimmed };
}

export function sanitizePhone(
  raw: unknown,
  required = false
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    if (required) {
      return { ok: false, error: 'A valid phone or WhatsApp number is required.' };
    }
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Invalid phone number format.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    if (required) {
      return { ok: false, error: 'A valid phone or WhatsApp number is required.' };
    }
    return { ok: true, value: null };
  }
  if (!PHONE_REGEX.test(trimmed)) {
    return { ok: false, error: 'Phone number must be 6–35 digits/standard characters.' };
  }
  return { ok: true, value: trimmed };
}

export function validateHttpsUrl(
  raw: unknown
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'URL must be a string.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  if (trimmed.length > 500) {
    return { ok: false, error: 'URL exceeds 500 characters.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'Only https:// URLs are allowed.' };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: 'Invalid URL format.' };
  }
}

export function validateMediaUrls(
  raw: unknown
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'media_urls must be an array.' };
  }
  if (raw.length > 4) {
    return { ok: false, error: 'A maximum of 4 media URLs is allowed per post.' };
  }
  const cleaned: string[] = [];
  for (const item of raw) {
    const res = validateHttpsUrl(item);
    if (!res.ok || !res.value) {
      return { ok: false, error: 'Each media URL must be a valid https:// URL.' };
    }
    cleaned.push(res.value);
  }
  return { ok: true, value: cleaned };
}

export function validateTags(
  raw: unknown
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'tags must be an array of strings.' };
  }
  const deduped = Array.from(
    new Set(raw.filter((t): t is string => typeof t === 'string').map((t) => t.trim()).filter(Boolean))
  );
  if (deduped.length > 10) {
    return { ok: false, error: 'Maximum 10 tags allowed.' };
  }
  for (const tag of deduped) {
    if (!isOneOf(tag, VALID_TAGS)) {
      return { ok: false, error: `Unsupported tag: ${tag}` };
    }
  }
  return { ok: true, value: deduped };
}

function slugCore(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}

/**
 * Builds a URL-safe slug. Names with no ASCII letters (e.g. Devanagari) fall back
 * to `fallbackText` (typically the city) instead of a meaningless "place" slug.
 */
export function slugifyPlaceName(name: string, uniqueSuffix?: string, fallbackText?: string): string {
  const base = slugCore(name) || slugCore(fallbackText || '') || 'place';
  const suffix = uniqueSuffix ?? crypto.randomUUID().slice(0, 6);
  return `${base}-${suffix}`;
}

/** Normalises a business name for duplicate detection (case, spacing and punctuation insensitive). */
export function normalizePlaceName(name: string): string {
  return name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Escapes LIKE/ILIKE wildcards so user text is matched literally (Postgres default escape is backslash). */
export function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

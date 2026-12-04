import {
  Wifi,
  Zap,
  Mountain,
  Leaf,
  Droplets,
  Luggage,
  Music,
  PawPrint,
  type LucideIcon,
} from 'lucide-react';

export const PRESET_LOCATIONS = [
  { label: 'Lakeside, Pokhara', lat: 28.2096, lng: 83.9595 },
  { label: 'Thamel, Kathmandu', lat: 27.7154, lng: 85.3123 },
  { label: 'Jhamsikhel, Lalitpur', lat: 27.6797, lng: 85.3055 },
  { label: 'Butwal, Rupandehi', lat: 27.7006, lng: 83.4484 },
  { label: 'Sauraha, Chitwan', lat: 27.5795, lng: 84.4945 },
] as const;

export const PLACE_CATEGORIES = [
  { id: 'cafe', label: 'Cafes', singularLabel: 'Cafe' },
  { id: 'restaurant', label: 'Restaurants', singularLabel: 'Restaurant' },
  { id: 'hotel', label: 'Hotels', singularLabel: 'Hotel' },
  { id: 'homestay', label: 'Homestays', singularLabel: 'Homestay' },
  { id: 'bar', label: 'Rooftop & Bars', singularLabel: 'Rooftop / Bar' },
  { id: 'street_food', label: 'Street Food', singularLabel: 'Street Food' },
] as const;

export interface AmenityTagOption {
  id: string;
  label: string;
  icon: LucideIcon;
}

export const AMENITY_TAGS: AmenityTagOption[] = [
  { id: 'fast_wifi', label: 'Fast Wi-Fi', icon: Wifi },
  { id: 'power_backup', label: 'Power Backup', icon: Zap },
  { id: 'mountain_view', label: 'Mountain View', icon: Mountain },
  { id: 'veg_vegan', label: 'Veg / Vegan', icon: Leaf },
  { id: 'hot_shower', label: 'Hot Shower', icon: Droplets },
  { id: 'bag_storage', label: 'Bag Storage', icon: Luggage },
  { id: 'live_music', label: 'Live Music', icon: Music },
  { id: 'pet_friendly', label: 'Pet Friendly', icon: PawPrint },
];

export function formatCategoryLabel(category: string): string {
  const match = PLACE_CATEGORIES.find((c) => c.id === category);
  return match ? match.singularLabel : category.replace(/_/g, ' ');
}

export function formatDistance(distanceMeters?: number | null): string {
  if (distanceMeters === undefined || distanceMeters === null || !Number.isFinite(distanceMeters)) {
    return '';
  }
  if (distanceMeters < 1000) {
    return `${Math.max(1, Math.round(distanceMeters))} m away`;
  }
  return `${(distanceMeters / 1000).toFixed(1)} km away`;
}

export function extractPrimaryPhone(raw?: string | null): string | null {
  if (!raw) return null;
  const firstSegment = raw
    .split(/[;,/|\n]/)
    .map((part) => part.trim())
    .find((part) => /\d{6,}/.test(part.replace(/\D/g, '')));
  return firstSegment || null;
}

export function formatTelHref(raw?: string | null): string | null {
  const primary = extractPrimaryPhone(raw);
  if (!primary) return null;
  const cleaned = primary.replace(/[^\d+]/g, '');
  if (cleaned.replace(/\D/g, '').length < 6) return null;
  return `tel:${cleaned}`;
}

export function formatWhatsAppHref(raw?: string | null): string | null {
  const primary = extractPrimaryPhone(raw);
  if (!primary) return null;
  let digits = primary.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('00977')) {
    digits = digits.slice(2);
  } else if (digits.length === 10 && (digits.startsWith('98') || digits.startsWith('97'))) {
    digits = `977${digits}`;
  } else if (digits.length === 11 && digits.startsWith('098')) {
    digits = `977${digits.slice(1)}`;
  }

  if (digits.length < 10 || digits.length > 15) {
    return null;
  }
  return `https://wa.me/${digits}`;
}

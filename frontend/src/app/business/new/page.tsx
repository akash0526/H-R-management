'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, MapPin, CheckCircle2, Search, ArrowRight, ImagePlus, X } from 'lucide-react';
import { compressAndUploadImage } from '@/lib/uploadImage';
import { buildApiUrl } from '@/lib/api';
import { AMENITY_TAGS, PLACE_CATEGORIES } from '@/lib/constants';
import {
  NEPAL_DISTRICTS,
  NEPAL_HUB_PRESETS,
  NEPAL_PROVINCES,
  NepalHubPreset,
} from '@/lib/nepalRegions';
import { useAuthUser } from '@/lib/useAuthUser';

/** Nearest official district centre to a point; used to check that coordinates match the chosen district. */
function nearestDistrictName(lat: number, lng: number): string {
  let best = NEPAL_DISTRICTS[0];
  let bestDist = Infinity;
  for (const d of NEPAL_DISTRICTS) {
    const dist = (d.lat - lat) ** 2 + (d.lng - lng) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  return best.name;
}

export default function NewBusinessPage() {
  const { user, accessToken } = useAuthUser();

  const [name, setName] = useState('');
  const [category, setCategory] = useState('cafe');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [locationLookup, setLocationLookup] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [priceTier, setPriceTier] = useState('mid');
  const [whatsapp, setWhatsapp] = useState('');
  const [phone, setPhone] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [coverUrl, setCoverUrl] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [createdSlug, setCreatedSlug] = useState<string | null>(null);
  const [status, setStatus] = useState<{
    type: 'idle' | 'loading' | 'success' | 'error';
    message?: string;
  }>({ type: 'idle' });

  const toggleTag = (tagId: string) => {
    setTags((prev) =>
      prev.includes(tagId) ? prev.filter((t) => t !== tagId) : [...prev, tagId]
    );
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setStatus({ type: 'error', message: 'Your browser does not support GPS.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setStatus({ type: 'idle' });
      },
      () => {
        setStatus({
          type: 'error',
          message: 'GPS access denied. Search your area below or enter coordinates manually.',
        });
      }
    );
  };

  const handleLookupArea = async () => {
    if (!locationLookup.trim()) return;
    setLookingUp(true);
    try {
      const q = encodeURIComponent(`${locationLookup.trim()}, Nepal`);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=1`
      );
      if (res.ok) {
        const results = await res.json();
        if (results.length > 0) {
          setLat(parseFloat(results[0].lat).toFixed(6));
          setLng(parseFloat(results[0].lon).toFixed(6));
          if (!city.trim()) {
            setCity(locationLookup.trim().split(',')[0].trim());
          }
          setStatus({ type: 'idle' });
        } else {
          setStatus({
            type: 'error',
            message: `Could not find coordinates for "${locationLookup.trim()}".`,
          });
        }
      }
    } catch {
      setStatus({ type: 'error', message: 'Location lookup failed. Enter coordinates manually.' });
    } finally {
      setLookingUp(false);
    }
  };

  const applyPreset = (preset: NepalHubPreset) => {
    const parts = preset.label.split(',').map((s) => s.trim());
    setProvince(preset.province);
    setDistrict(preset.district);
    setCity(parts[1] || parts[0].split('(')[0].trim() || preset.district);
    if (parts.length > 1) {
      setNeighborhood(parts[0]);
    }
    setLat(preset.lat.toFixed(6));
    setLng(preset.lng.toFixed(6));
  };

  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingCover(true);
    setStatus({ type: 'idle' });
    try {
      setCoverUrl(await compressAndUploadImage(file));
    } catch (err: unknown) {
      setStatus({ type: 'error', message: err instanceof Error ? err.message : 'Photo upload failed.' });
    } finally {
      setUploadingCover(false);
    }
  };

  const handleDistrictChange = (nextDistrict: string) => {
    setDistrict(nextDistrict);
    const distObj = NEPAL_DISTRICTS.find((d) => d.name === nextDistrict);
    if (distObj) {
      setProvince(distObj.province);
      if (!city.trim()) {
        setCity(distObj.headquarters.split('/')[0].trim());
      }
      // Keep coordinates only if they already lie in the chosen district (e.g. from GPS);
      // otherwise a preset or earlier lookup would save the business in the wrong place.
      const currentLat = parseFloat(lat);
      const currentLng = parseFloat(lng);
      const coordsInDistrict =
        Number.isFinite(currentLat) &&
        Number.isFinite(currentLng) &&
        nearestDistrictName(currentLat, currentLng) === distObj.name;
      if (!coordsInDistrict) {
        setLat(distObj.lat.toFixed(6));
        setLng(distObj.lng.toFixed(6));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatedSlug(null);

    if (!accessToken) {
      setStatus({ type: 'error', message: 'Please sign in first to list your business.' });
      return;
    }

    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);
    if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
      setStatus({
        type: 'error',
        message: 'Please set your location coordinates using GPS, area lookup, or manual entry.',
      });
      return;
    }

    setStatus({ type: 'loading' });

    try {
      const res = await fetch(buildApiUrl('/api/places'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          name,
          category,
          description,
          province: province || undefined,
          district: district || undefined,
          city,
          neighborhood,
          address,
          lat: parsedLat,
          lng: parsedLng,
          price_tier: priceTier,
          tags,
          whatsapp,
          phone,
          cover_image_url: coverUrl || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus({ type: 'error', message: data.error || 'Failed to create listing.' });
        return;
      }

      setCreatedSlug(data.place?.slug || null);
      setStatus({
        type: 'success',
        message: `Published "${data.place.name}"! Your page is owner-managed and ready for updates.`,
      });
      setName('');
      setDescription('');
      setCoverUrl('');
    } catch {
      setStatus({ type: 'error', message: 'Network error — could not reach the server.' });
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 pb-16">
      <header className="bg-white border-b border-stone-200 px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Discover
          </Link>
          <span className="text-sm font-bold text-rose-600">YatraPulse Business</span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 mt-4 space-y-4">
        {!user && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-amber-900">
              Sign in before submitting so you are linked as the owner of your business page.
            </p>
            <Link
              href="/login"
              className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
            >
              Sign In
            </Link>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-sm">
          <h1 className="text-xl font-bold text-stone-900">
            List Your Hotel, Cafe, or Restaurant
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            Connect directly with travellers and locals via WhatsApp, calls, and map directions.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4 mt-6">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Business Name *
              </label>
              <input
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Himalayan Java Lakeside"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  {PLACE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.singularLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Price Tier
                </label>
                <select
                  value={priceTier}
                  onChange={(e) => setPriceTier(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  <option value="budget">Budget</option>
                  <option value="mid">Mid-range</option>
                  <option value="luxury">Luxury</option>
                </select>
              </div>
            </div>

            {/* Intentional Location Selection (no silent Pokhara default) */}
            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-800">
                  Set Your Map Location *
                </span>
                <button
                  type="button"
                  onClick={useCurrentLocation}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Use Current GPS
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  value={locationLookup}
                  onChange={(e) => setLocationLookup(e.target.value)}
                  placeholder="Lookup town or street (e.g. Traffic Chowk, Butwal)"
                  className="flex-1 px-3 py-1.5 rounded-xl border border-stone-300 bg-white text-xs"
                />
                <button
                  type="button"
                  disabled={lookingUp || !locationLookup.trim()}
                  onClick={handleLookupArea}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-stone-900 text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                >
                  <Search className="w-3 h-3" />
                  {lookingUp ? '...' : 'Find'}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  'Thamel, Kathmandu',
                  'Lakeside, Pokhara',
                  'Butwal',
                  'Ilam Tea Gardens',
                  'Janakpur',
                  'Birendranagar, Surkhet',
                  'Dhangadhi',
                ]
                  .map((label) => NEPAL_HUB_PRESETS.find((h) => h.label === label))
                  .filter((h): h is NepalHubPreset => Boolean(h))
                  .map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="px-2.5 py-1 rounded-full bg-white border border-stone-200 text-[11px] text-stone-600 hover:bg-stone-100 cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Latitude *
                  </label>
                  <input
                    required
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    placeholder="e.g. 27.7006"
                    className="w-full px-3 py-1.5 rounded-xl border border-stone-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Longitude *
                  </label>
                  <input
                    required
                    value={lng}
                    onChange={(e) => setLng(e.target.value)}
                    placeholder="e.g. 83.4484"
                    className="w-full px-3 py-1.5 rounded-xl border border-stone-300 bg-white text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Province (All 7 Provinces)
                </label>
                <select
                  value={province}
                  onChange={(e) => {
                    setProvince(e.target.value);
                    if (
                      district &&
                      e.target.value &&
                      NEPAL_DISTRICTS.find((d) => d.name === district)?.province !== e.target.value
                    ) {
                      setDistrict('');
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  <option value="">Auto-detect from coordinates</option>
                  {NEPAL_PROVINCES.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name} Province
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  District (All 77 Districts)
                </label>
                <select
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  <option value="">Auto-detect from coordinates</option>
                  {(province
                    ? NEPAL_DISTRICTS.filter((d) => d.province === province)
                    : NEPAL_DISTRICTS
                  ).map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} ({d.headquarters})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">City / Town *</label>
                <input
                  required
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Butwal, Ilam, Jumla"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Neighborhood
                </label>
                <input
                  maxLength={100}
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  placeholder="e.g. Kalikanagar, Lakeside"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Street Address
                </label>
                <input
                  maxLength={250}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Optional street/landmark"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Description
              </label>
              <textarea
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell visitors what makes your place special..."
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Cover Photo (optional)</label>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  {uploadingCover ? 'Uploading...' : coverUrl ? 'Replace photo' : 'Upload photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingCover}
                    onChange={handleCoverChange}
                    className="hidden"
                  />
                </label>
                {coverUrl && (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={coverUrl} alt="Cover preview" className="h-12 w-16 object-cover rounded-lg border border-stone-200" />
                    <button
                      type="button"
                      onClick={() => setCoverUrl('')}
                      title="Remove photo"
                      className="p-1.5 rounded-lg border border-stone-200 text-stone-500 hover:text-stone-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-2">
                Tags & Amenities
              </label>
              <div className="flex flex-wrap gap-2">
                {AMENITY_TAGS.map((tag) => {
                  const Icon = tag.icon;
                  const active = tags.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTag(tag.id)}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                        active
                          ? 'bg-rose-50 border-rose-500 text-rose-700'
                          : 'bg-white border-stone-200 text-stone-600'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      {tag.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  WhatsApp Number
                </label>
                <input
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="+977 98..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Phone Number
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+977 71..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
            </div>

            {status.type === 'error' && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-xl">
                {status.message}
              </p>
            )}
            {status.type === 'success' && (
              <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {status.message}
                </span>
                {createdSlug && (
                  <Link
                    href={`/places/${createdSlug}`}
                    className="inline-flex items-center gap-1 font-bold text-emerald-900 underline"
                  >
                    View Page <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={status.type === 'loading'}
              className="w-full py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
            >
              {status.type === 'loading' ? 'Saving...' : 'Publish Business'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

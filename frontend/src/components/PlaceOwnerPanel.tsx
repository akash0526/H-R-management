'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, CheckCircle2 } from 'lucide-react';
import { useAuthUser } from '@/lib/useAuthUser';
import { buildApiUrl } from '@/lib/api';
import { AMENITY_TAGS, PLACE_CATEGORIES } from '@/lib/constants';
import { NEPAL_DISTRICTS, NEPAL_PROVINCES } from '@/lib/nepalRegions';
import CreatePostForm from './CreatePostForm';

export interface EditablePlaceFields {
  id: string;
  owner_id?: string | null;
  name: string;
  category: string;
  price_tier: string;
  province?: string | null;
  district?: string | null;
  city: string;
  neighborhood?: string | null;
  address?: string | null;
  description?: string | null;
  tags: string[];
  whatsapp?: string | null;
  phone?: string | null;
  lat?: number | null;
  lng?: number | null;
}

export default function PlaceOwnerPanel({ place }: { place: EditablePlaceFields }) {
  const router = useRouter();
  const { user, accessToken } = useAuthUser();
  const [editing, setEditing] = useState(false);

  const [name, setName] = useState(place.name);
  const [category, setCategory] = useState(place.category);
  const [priceTier, setPriceTier] = useState(place.price_tier || 'mid');
  const [province, setProvince] = useState(place.province || '');
  const [district, setDistrict] = useState(place.district || '');
  const [city, setCity] = useState(place.city);
  const [neighborhood, setNeighborhood] = useState(place.neighborhood || '');
  const [address, setAddress] = useState(place.address || '');
  const [description, setDescription] = useState(place.description || '');
  const [tags, setTags] = useState<string[]>(place.tags || []);
  const [whatsapp, setWhatsapp] = useState(place.whatsapp || '');
  const [phone, setPhone] = useState(place.phone || '');
  const [lat, setLat] = useState(place.lat !== undefined && place.lat !== null ? String(place.lat) : '');
  const [lng, setLng] = useState(place.lng !== undefined && place.lng !== null ? String(place.lng) : '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!user || !place.owner_id || user.id !== place.owner_id) {
    return null;
  }

  const toggleTag = (tagId: string) => {
    setTags((prev) =>
      prev.includes(tagId) ? prev.filter((t) => t !== tagId) : [...prev, tagId]
    );
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setSaving(true);
    setFeedback(null);

    try {
      const payload: Record<string, unknown> = {
        name,
        category,
        price_tier: priceTier,
        province: province || undefined,
        district: district || undefined,
        city,
        neighborhood,
        address,
        description,
        tags,
        whatsapp,
        phone,
      };
      if (lat.trim() && lng.trim()) {
        payload.lat = parseFloat(lat);
        payload.lng = parseFloat(lng);
      }

      const res = await fetch(buildApiUrl(`/api/places/${place.id}`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not save changes.' });
        return;
      }

      setFeedback({ type: 'success', text: 'Business details updated.' });
      setEditing(false);
      router.refresh();
    } catch {
      setFeedback({ type: 'error', text: 'Network error while updating business.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-stone-900 text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-rose-300">Owner Controls</p>
          <p className="text-xs text-stone-300">
            You manage this listing. Keep your contact details current or publish a fresh update below.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing((v) => !v);
            setFeedback(null);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-stone-900 text-xs font-semibold hover:bg-stone-100 cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
          {editing ? 'Close Editor' : 'Edit Listing'}
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center gap-1.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          {feedback.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          {feedback.text}
        </div>
      )}

      {editing && (
        <form
          onSubmit={handleSaveEdit}
          className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-sm"
        >
          <h3 className="text-sm font-bold text-stone-900">Edit Business Profile</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Business Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  {PLACE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.singularLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Price Tier</label>
                <select
                  value={priceTier}
                  onChange={(e) => setPriceTier(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  <option value="budget">Budget</option>
                  <option value="mid">Mid-range</option>
                  <option value="luxury">Luxury</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Province</label>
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
                <option value="">Select Province</option>
                {NEPAL_PROVINCES.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} Province
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">District</label>
              <select
                value={district}
                onChange={(e) => {
                  const next = e.target.value;
                  setDistrict(next);
                  const dObj = NEPAL_DISTRICTS.find((d) => d.name === next);
                  if (dObj) setProvince(dObj.province);
                }}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
              >
                <option value="">Select District</option>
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
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Neighborhood</label>
              <input
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Street Address</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Latitude</label>
              <input
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="e.g. 28.2096"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Longitude</label>
              <input
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                placeholder="e.g. 83.9595"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">Amenities & Tags</label>
            <div className="flex flex-wrap gap-1.5">
              {AMENITY_TAGS.map((tag) => {
                const active = tags.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTag(tag.id)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                      active
                        ? 'bg-rose-50 border-rose-500 text-rose-700'
                        : 'bg-white border-stone-200 text-stone-600'
                    }`}
                  >
                    {tag.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">WhatsApp</label>
              <input
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="+977 98..."
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+977 61..."
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-medium text-stone-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      <CreatePostForm placeId={place.id} />
    </div>
  );
}

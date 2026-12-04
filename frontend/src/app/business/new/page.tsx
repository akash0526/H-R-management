'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, MapPin, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

const AVAILABLE_TAGS = [
  { id: 'fast_wifi', label: 'Fast Wi-Fi' },
  { id: 'power_backup', label: 'Power Backup' },
  { id: 'mountain_view', label: 'Mountain View' },
  { id: 'veg_vegan', label: 'Veg / Vegan' },
  { id: 'live_music', label: 'Live Music' },
  { id: 'pet_friendly', label: 'Pet Friendly' },
];

export default function NewBusinessPage() {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('cafe');
  const [city, setCity] = useState('Pokhara');
  const [neighborhood, setNeighborhood] = useState('Lakeside');
  const [description, setDescription] = useState('');
  const [lat, setLat] = useState('28.2096');
  const [lng, setLng] = useState('83.9595');
  const [priceTier, setPriceTier] = useState('mid');
  const [whatsapp, setWhatsapp] = useState('');
  const [phone, setPhone] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [status, setStatus] = useState<{ type: 'idle' | 'loading' | 'success' | 'error'; message?: string }>({
    type: 'idle',
  });

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null);
    });
  }, []);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

  const toggleTag = (tagId: string) => {
    setTags((prev) =>
      prev.includes(tagId) ? prev.filter((t) => t !== tagId) : [...prev, tagId]
    );
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setLat(pos.coords.latitude.toFixed(6));
      setLng(pos.coords.longitude.toFixed(6));
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus({ type: 'loading' });

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setStatus({ type: 'error', message: 'Please sign in first to list your business.' });
        return;
      }

      const res = await fetch(`${apiUrl}/api/places`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name,
          category,
          description,
          city,
          neighborhood,
          lat: parseFloat(lat),
          lng: parseFloat(lng),
          price_tier: priceTier,
          tags,
          whatsapp,
          phone,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setStatus({ type: 'error', message: data.error || 'Failed to create place' });
        return;
      }

      setStatus({
        type: 'success',
        message: `Created "${data.place.name}"!`,
      });
      setName('');
      setDescription('');
    } catch {
      setStatus({ type: 'error', message: 'Network error — is the backend running?' });
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 pb-16">
      <header className="bg-white border-b border-stone-200 px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700">
            <ArrowLeft className="w-4 h-4" />
            Back to Discover
          </Link>
          <span className="text-sm font-bold text-rose-600">YatraPulse Business</span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 mt-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-sm">
          <h1 className="text-xl font-bold text-stone-900">List Your Hotel, Cafe, or Restaurant</h1>
          <p className="text-xs text-stone-500 mt-1">
            100% free. Connect directly with tourists and locals via WhatsApp, calls, and map directions.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4 mt-6">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Business Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Himalayan Java Lakeside"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Category *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  <option value="cafe">Cafe</option>
                  <option value="restaurant">Restaurant</option>
                  <option value="hotel">Hotel</option>
                  <option value="homestay">Homestay</option>
                  <option value="bar">Rooftop / Bar</option>
                  <option value="street_food">Street Food</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Price Tier</label>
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">City *</label>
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
                  placeholder="e.g. Lakeside, Thamel"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-stone-700">Coordinates (Lat / Lng) *</label>
                <button
                  type="button"
                  onClick={useCurrentLocation}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                >
                  <MapPin className="w-3 h-3" />
                  Use Current GPS
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  placeholder="Latitude"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
                <input
                  required
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  placeholder="Longitude"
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
                placeholder="Tell tourists & locals what makes your place special..."
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-2">Tags & Amenities</label>
              <div className="flex flex-wrap gap-2">
                {AVAILABLE_TAGS.map((tag) => {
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">WhatsApp Number</label>
                <input
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="+977 98..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Phone Number</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+977 61..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
            </div>

            {status.type === 'error' && (
              <p className="text-xs text-red-600 bg-red-50 p-3 rounded-xl">{status.message}</p>
            )}
            {status.type === 'success' && (
              <p className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded-xl flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                {status.message}
              </p>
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

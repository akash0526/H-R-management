'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MapPin, Navigation, Search, Wifi, Mountain, Zap, Leaf, Phone, MessageCircle, List, Map as MapIcon, Bookmark } from 'lucide-react';
import MapView, { PlacePin } from '@/components/MapView';
import { supabase } from '@/lib/supabase';

interface Place extends PlacePin {
  description?: string;
  city: string;
  price_tier: string;
  tags: string[];
  whatsapp?: string;
  phone?: string;
  cover_image_url?: string;
}

interface NearbyPost {
  id: string;
  post_type: 'update' | 'special' | 'event' | 'vibe';
  caption: string;
  media_urls: string[];
  event_date?: string;
  created_at: string;
  places: {
    id: string;
    name: string;
    slug: string;
    category: string;
    neighborhood?: string;
    city: string;
  };
}

const PRESET_LOCATIONS = [
  { label: 'Lakeside, Pokhara', lat: 28.2096, lng: 83.9595 },
  { label: 'Thamel, Kathmandu', lat: 27.7154, lng: 85.3123 },
  { label: 'Jhamsikhel, Lalitpur', lat: 27.6797, lng: 85.3055 },
  { label: 'Sauraha, Chitwan', lat: 27.5795, lng: 84.4945 },
];

const CATEGORIES = [
  { id: '', label: 'All' },
  { id: 'cafe', label: 'Cafes' },
  { id: 'restaurant', label: 'Restaurants' },
  { id: 'hotel', label: 'Hotels' },
  { id: 'homestay', label: 'Homestays' },
  { id: 'bar', label: 'Rooftop & Bars' },
];

const TAGS = [
  { id: 'fast_wifi', label: 'Fast Wi-Fi', icon: Wifi },
  { id: 'power_backup', label: 'Power Backup', icon: Zap },
  { id: 'mountain_view', label: 'Mountain View', icon: Mountain },
  { id: 'veg_vegan', label: 'Veg / Vegan', icon: Leaf },
  { id: 'hot_shower', label: 'Hot Shower', icon: Zap },
  { id: 'bag_storage', label: 'Bag Storage', icon: MapPin },
];

export default function HomePage() {
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: PRESET_LOCATIONS[0].lat,
    lng: PRESET_LOCATIONS[0].lng,
  });
  const [locationLabel, setLocationLabel] = useState(PRESET_LOCATIONS[0].label);
  const [radius, setRadius] = useState(5000);
  const [category, setCategory] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [pulsePosts, setPulsePosts] = useState<NearbyPost[]>([]);
  const [feedTab, setFeedTab] = useState<'places' | 'pulse'>('places');
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'split' | 'feed' | 'map'>('split');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [savedPlaceIds, setSavedPlaceIds] = useState<Record<string, boolean>>({});

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

  useEffect(() => {
    const fetchNearby = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          lat: coords.lat.toString(),
          lng: coords.lng.toString(),
          radius: radius.toString(),
        });
        if (category) params.set('category', category);
        if (selectedTags.length > 0) params.set('tags', selectedTags.join(','));

        const res = await fetch(`${apiUrl}/api/places/nearby?${params.toString()}&limit=20&offset=0`);
        if (res.ok) {
          const data = await res.json();
          setPlaces(data.places || []);
          setHasMore(Boolean(data.hasMore));
          setOffset(20);
        }

        if (feedTab === 'pulse') {
          const pulseRes = await fetch(
            `${apiUrl}/api/posts/nearby?lat=${coords.lat}&lng=${coords.lng}&radius=${radius}`
          );
          if (pulseRes.ok) {
            const pulseData = await pulseRes.json();
            setPulsePosts(pulseData.posts || []);
          }
        }
      } catch (err) {
        console.error('Failed to fetch places:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchNearby();
  }, [coords, radius, category, selectedTags, feedTab, apiUrl]);

  const handleNearMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setLocationLabel('Near Me (GPS)');
    });
  };

  const handleLocationSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearchingLocation(true);
    try {
      const q = encodeURIComponent(`${searchQuery.trim()}, Nepal`);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=1`
      );
      if (res.ok) {
        const results = await res.json();
        if (results.length > 0) {
          setCoords({
            lat: parseFloat(results[0].lat),
            lng: parseFloat(results[0].lon),
          });
          setLocationLabel(searchQuery.trim());
        }
      }
    } catch (err) {
      console.error('Location search failed:', err);
    } finally {
      setSearchingLocation(false);
    }
  };

  const loadMorePlaces = async () => {
    const params = new URLSearchParams({
      lat: coords.lat.toString(),
      lng: coords.lng.toString(),
      radius: radius.toString(),
      limit: '20',
      offset: offset.toString(),
    });
    if (category) params.set('category', category);
    if (selectedTags.length > 0) params.set('tags', selectedTags.join(','));

    const res = await fetch(`${apiUrl}/api/places/nearby?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setPlaces((prev) => [...prev, ...(data.places || [])]);
      setHasMore(Boolean(data.hasMore));
      setOffset((prev) => prev + 20);
    }
  };

  const toggleTag = (tagId: string) => {
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((t) => t !== tagId) : [...prev, tagId]
    );
  };

  const handleSavePlace = async (placeId: string) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      window.location.href = '/login';
      return;
    }

    try {
      // 1. Get user's existing boards
      const listsRes = await fetch(`${apiUrl}/api/lists`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const listsData = await listsRes.json();
      let boardId = listsData.lists?.[0]?.id;

      // 2. Auto-create a default board if none exists
      if (!boardId) {
        const createRes = await fetch(`${apiUrl}/api/lists`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ title: 'My Nepal Favorites' }),
        });
        const createData = await createRes.json();
        boardId = createData.list?.id;
      }

      if (!boardId) return;

      // 3. Save place to board
      const saveRes = await fetch(`${apiUrl}/api/lists/${boardId}/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ place_id: placeId }),
      });

      if (saveRes.ok) {
        setSavedPlaceIds((prev) => ({ ...prev, [placeId]: true }));
      }
    } catch (err) {
      console.error('Failed to save place:', err);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-stone-200 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold tracking-tight text-rose-600">YatraPulse</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 font-medium">
              Nepal
            </span>
          </div>

          {/* Location Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            <form onSubmit={handleLocationSearch} className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any place in Nepal..."
                className="pl-8 pr-3 py-1.5 rounded-full border border-stone-300 bg-white text-sm w-48 sm:w-56 focus:outline-none focus:border-rose-500"
              />
              {searchingLocation && (
                <span className="text-[10px] text-stone-400 ml-1.5">...</span>
              )}
            </form>

            <button
              onClick={handleNearMe}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-600 text-white text-sm font-medium hover:bg-rose-700 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              Near Me
            </button>

            <select
              value={locationLabel}
              onChange={(e) => {
                const preset = PRESET_LOCATIONS.find((p) => p.label === e.target.value);
                if (preset) {
                  setCoords({ lat: preset.lat, lng: preset.lng });
                  setLocationLabel(preset.label);
                }
              }}
              className="px-3 py-1.5 rounded-full border border-stone-300 bg-white text-sm font-medium"
            >
              {PRESET_LOCATIONS.map((loc) => (
                <option key={loc.label} value={loc.label}>
                  {loc.label}
                </option>
              ))}
              {locationLabel === 'Near Me (GPS)' && (
                <option value="Near Me (GPS)">Near Me (GPS)</option>
              )}
            </select>

            <select
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="px-3 py-1.5 rounded-full border border-stone-300 bg-white text-sm"
            >
              <option value={100}>Within 100 m</option>
              <option value={250}>Within 250 m</option>
              <option value={500}>Within 500 m</option>
              <option value={1000}>Within 1 km</option>
              <option value={5000}>Within 5 km</option>
              <option value={15000}>Within 15 km</option>
            </select>

            <Link
              href="/saved"
              className="px-3 py-1.5 rounded-full border border-stone-300 text-stone-700 text-sm font-medium hover:bg-stone-100"
            >
              Saved
            </Link>

            <Link
              href="/business/new"
              className="px-3 py-1.5 rounded-full border border-stone-900 text-stone-900 text-sm font-medium hover:bg-stone-100"
            >
              + List Business
            </Link>

            <Link
              href="/login"
              className="px-3 py-1.5 rounded-full bg-stone-900 text-white text-sm font-medium hover:bg-stone-800"
            >
              Sign In
            </Link>
          </div>
        </div>

        {/* Category & Tag Filters */}
        <div className="max-w-7xl mx-auto mt-3 flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                category === cat.id
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {cat.label}
            </button>
          ))}

          <span className="h-4 w-px bg-stone-300 mx-1" />

          {TAGS.map((tag) => {
            const Icon = tag.icon;
            const active = selectedTags.includes(tag.id);
            return (
              <button
                key={tag.id}
                onClick={() => toggleTag(tag.id)}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                  active
                    ? 'bg-rose-50 border-rose-500 text-rose-700'
                    : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-100'
                }`}
              >
                <Icon className="w-3 h-3" />
                {tag.label}
              </button>
            );
          })}

          {/* Mobile View Toggle */}
          <div className="ml-auto flex items-center gap-1 lg:hidden">
            <button
              onClick={() => setViewMode(viewMode === 'map' ? 'feed' : 'map')}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-stone-900 text-white text-xs font-medium"
            >
              {viewMode === 'map' ? <List className="w-3.5 h-3.5" /> : <MapIcon className="w-3.5 h-3.5" />}
              {viewMode === 'map' ? 'Feed' : 'Map'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Dual View: Feed + Map */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Feed Column */}
        <section
          className={`lg:col-span-6 space-y-4 ${viewMode === 'map' ? 'hidden lg:block' : 'block'}`}
        >
          <div className="flex items-center justify-between">
            <h1 className="text-sm font-semibold text-stone-600">
              {loading
                ? 'Searching...'
                : feedTab === 'places'
                ? `${places.length} places near ${locationLabel}`
                : `${pulsePosts.length} live updates near ${locationLabel}`}
            </h1>
            <div className="inline-flex rounded-full bg-stone-200 p-0.5">
              <button
                onClick={() => setFeedTab('places')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                  feedTab === 'places' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                }`}
              >
                Places
              </button>
              <button
                onClick={() => setFeedTab('pulse')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                  feedTab === 'pulse' ? 'bg-white text-rose-600 shadow-sm' : 'text-stone-600'
                }`}
              >
                Live Pulse
              </button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3 animate-pulse"
                >
                  <div className="h-40 bg-stone-200 rounded-xl" />
                  <div className="h-4 bg-stone-200 rounded w-1/3" />
                  <div className="h-5 bg-stone-200 rounded w-2/3" />
                  <div className="h-3 bg-stone-200 rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : feedTab === 'pulse' ? (
            pulsePosts.length === 0 && !loading ? (
              <div className="p-8 text-center bg-white rounded-2xl border border-stone-200">
                <p className="text-sm font-medium text-stone-700">No live updates in this area yet.</p>
                <p className="text-xs text-stone-500 mt-1">
                  Switch to Places or try a larger radius.
                </p>
              </div>
            ) : (
              pulsePosts.map((post) => (
                <article
                  key={post.id}
                  className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <Link href={`/places/${post.places.slug}`} className="hover:underline">
                      <p className="text-sm font-bold text-stone-900">{post.places.name}</p>
                      <p className="text-[11px] text-stone-500">
                        {post.places.neighborhood ? `${post.places.neighborhood}, ` : ''}
                        {post.places.city}
                      </p>
                    </Link>
                    <span className="text-[11px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
                      {post.post_type}
                    </span>
                  </div>
                  <p className="text-sm text-stone-800 whitespace-pre-line">{post.caption}</p>
                  {post.media_urls?.[0] && (
                    <img
                      src={post.media_urls[0]}
                      alt={post.places.name}
                      className="w-full h-48 object-cover rounded-xl"
                    />
                  )}
                </article>
              ))
            )
          ) : places.length === 0 && !loading ? (
            <div className="p-8 text-center bg-white rounded-2xl border border-stone-200">
              <MapPin className="w-8 h-8 text-stone-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-stone-700">No places found yet in this area.</p>
              <p className="text-xs text-stone-500 mt-1">
                Try increasing the radius or removing some filters.
              </p>
              {(category || selectedTags.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setCategory('');
                    setSelectedTags([]);
                  }}
                  className="mt-3 px-4 py-1.5 rounded-full bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            places.map((place) => (
              <article
                key={place.id}
                className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm hover:shadow-md transition"
              >
                {place.cover_image_url && (
                  <img
                    src={place.cover_image_url}
                    alt={place.name}
                    className="w-full h-48 object-cover"
                  />
                )}
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] uppercase tracking-wider font-semibold text-rose-600">
                        {place.category} • {place.price_tier}
                      </span>
                      <Link href={`/places/${place.slug}`} className="hover:underline">
                        <h2 className="text-lg font-bold text-stone-900">{place.name}</h2>
                      </Link>
                      <p className="text-xs text-stone-500">
                        {place.neighborhood ? `${place.neighborhood}, ` : ''}
                        {place.city}
                        {place.distance_meters !== undefined &&
                          ` • ${(place.distance_meters / 1000).toFixed(1)} km away`}
                      </p>
                    </div>
                  </div>

                  {place.description && (
                    <p className="text-sm text-stone-600 mt-2 line-clamp-2">{place.description}</p>
                  )}

                  {/* Tags */}
                  {place.tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {place.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[11px] px-2 py-0.5 rounded-full bg-stone-100 text-stone-600"
                        >
                          #{tag.replace('_', ' ')}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Direct Actions (No Booking Fees) */}
                  <div className="flex items-center gap-2 mt-4 pt-3 border-t border-stone-100">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-medium hover:bg-stone-800"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Directions
                    </a>
                    {place.whatsapp && (
                      <a
                        href={`https://wa.me/${place.whatsapp.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                    )}
                    {place.phone && (
                      <a
                        href={`tel:${place.phone}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 text-xs font-medium hover:bg-stone-100"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Call
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSavePlace(place.id)}
                      className={`ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                        savedPlaceIds[place.id]
                          ? 'bg-rose-50 border-rose-300 text-rose-700'
                          : 'border-stone-300 text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      {savedPlaceIds[place.id] ? 'Saved ✓' : 'Save'}
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}

          {feedTab === 'places' && hasMore && !loading && (
            <button
              type="button"
              onClick={loadMorePlaces}
              className="w-full py-2.5 rounded-xl border border-stone-300 bg-white text-sm font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
            >
              Load More Places
            </button>
          )}
        </section>

        {/* Map Column */}
        <section
          className={`lg:col-span-6 lg:sticky lg:top-32 lg:h-[calc(100vh-9rem)] ${
            viewMode === 'feed' ? 'hidden lg:block' : 'block h-[70vh]'
          }`}
        >
          <MapView center={[coords.lng, coords.lat]} places={places} />
        </section>
      </main>
    </div>
  );
}

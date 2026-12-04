'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Navigation,
  Search,
  Phone,
  MessageCircle,
  List,
  Map as MapIcon,
  Bookmark,
  AlertCircle,
  RefreshCw,
  Shield,
  LogOut,
  CheckCircle2,
} from 'lucide-react';
import MapView, { PlacePin } from '@/components/MapView';
import SaveToBoardModal, { UserBoardSummary } from '@/components/SaveToBoardModal';
import { buildApiUrl } from '@/lib/api';
import {
  AMENITY_TAGS,
  PLACE_CATEGORIES,
  PRESET_LOCATIONS,
  formatCategoryLabel,
  formatDistance,
  formatTelHref,
  formatWhatsAppHref,
} from '@/lib/constants';
import { useAuthUser } from '@/lib/useAuthUser';

interface Place extends PlacePin {
  description?: string;
  city: string;
  price_tier: string;
  tags: string[];
  whatsapp?: string;
  phone?: string;
  cover_image_url?: string;
  is_claimed?: boolean;
  is_verified?: boolean;
}

interface NearbyPost {
  id: string;
  post_type: 'update' | 'special' | 'event' | 'vibe';
  caption: string;
  media_urls: string[];
  event_date?: string;
  created_at: string;
  distance_meters?: number;
  places: {
    id: string;
    name: string;
    slug: string;
    category: string;
    neighborhood?: string;
    city: string;
  };
}

export default function HomePage() {
  const { user, accessToken, isAdmin, signOut } = useAuthUser();

  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: PRESET_LOCATIONS[0].lat,
    lng: PRESET_LOCATIONS[0].lng,
  });
  const [locationLabel, setLocationLabel] = useState<string>(PRESET_LOCATIONS[0].label);
  const [radius, setRadius] = useState(5000);
  const [category, setCategory] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  const [places, setPlaces] = useState<Place[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  const [pulsePosts, setPulsePosts] = useState<NearbyPost[]>([]);
  const [feedTab, setFeedTab] = useState<'places' | 'pulse'>('places');
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [viewMode, setViewMode] = useState<'split' | 'feed' | 'map'>('split');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const [userBoards, setUserBoards] = useState<UserBoardSummary[]>([]);
  const [savingTarget, setSavingTarget] = useState<{ id: string; name: string } | null>(null);

  const loadUserBoards = useCallback(async () => {
    if (!accessToken) {
      setUserBoards([]);
      return;
    }
    try {
      const res = await fetch(buildApiUrl('/api/lists'), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUserBoards(data.lists || []);
      }
    } catch {
      // Non-blocking: saved state simply remains unhydrated on transient failure
    }
  }, [accessToken]);

  useEffect(() => {
    void loadUserBoards();
  }, [loadUserBoards]);

  const savedPlaceIds = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const board of userBoards) {
      for (const item of board.saved_list_items || []) {
        map[item.place_id] = true;
      }
    }
    return map;
  }, [userBoards]);

  useEffect(() => {
    const controller = new AbortController();

    const fetchNearby = async () => {
      setLoading(true);
      setFetchError(null);
      try {
        const params = new URLSearchParams({
          lat: coords.lat.toString(),
          lng: coords.lng.toString(),
          radius: radius.toString(),
        });
        if (category) params.set('category', category);
        if (selectedTags.length > 0) params.set('tags', selectedTags.join(','));

        const res = await fetch(
          buildApiUrl(`/api/places/nearby?${params.toString()}&limit=20&offset=0`),
          { signal: controller.signal }
        );
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || `Request failed (${res.status})`);
        }
        const data = await res.json();
        setPlaces(data.places || []);
        setHasMore(Boolean(data.hasMore));
        setOffset(20);

        if (feedTab === 'pulse') {
          const pulseRes = await fetch(
            buildApiUrl(`/api/posts/nearby?${params.toString()}&limit=30&offset=0`),
            { signal: controller.signal }
          );
          if (!pulseRes.ok) {
            const errBody = await pulseRes.json().catch(() => ({}));
            throw new Error(errBody.error || `Failed to load updates (${pulseRes.status})`);
          }
          const pulseData = await pulseRes.json();
          setPulsePosts(pulseData.posts || []);
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setFetchError(
          err instanceof Error
            ? err.message
            : 'Could not reach the YatraPulse server. Check your connection and try again.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void fetchNearby();
    return () => controller.abort();
  }, [coords.lat, coords.lng, radius, category, selectedTags, feedTab, retryNonce]);

  const handleNearMe = () => {
    setLocationNotice(null);
    if (!navigator.geolocation) {
      setLocationNotice('Your browser does not support GPS location.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocationLabel('Near Me (GPS)');
      },
      (geoErr) => {
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setLocationNotice('Location permission was denied. Enable GPS access or search by town name.');
        } else {
          setLocationNotice('Could not determine your GPS coordinates. Try searching a town instead.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleLocationSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    setSearchingLocation(true);
    setLocationNotice(null);
    try {
      const q = encodeURIComponent(`${trimmed}, Nepal`);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=1`
      );
      if (!res.ok) {
        setLocationNotice('Location lookup service is temporarily unavailable.');
        return;
      }
      const results = await res.json();
      if (results.length === 0) {
        setLocationNotice(`No location found in Nepal matching "${trimmed}".`);
        return;
      }
      setCoords({
        lat: parseFloat(results[0].lat),
        lng: parseFloat(results[0].lon),
      });
      setLocationLabel(trimmed);
    } catch {
      setLocationNotice('Could not look up that location. Check your internet connection.');
    } finally {
      setSearchingLocation(false);
    }
  };

  const loadMorePlaces = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        lat: coords.lat.toString(),
        lng: coords.lng.toString(),
        radius: radius.toString(),
        limit: '20',
        offset: offset.toString(),
      });
      if (category) params.set('category', category);
      if (selectedTags.length > 0) params.set('tags', selectedTags.join(','));

      const res = await fetch(buildApiUrl(`/api/places/nearby?${params.toString()}`));
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        setFetchError(errBody.error || 'Could not load more places.');
        return;
      }
      const data = await res.json();
      const incoming: Place[] = data.places || [];
      setPlaces((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const uniqueIncoming = incoming.filter((p) => !existingIds.has(p.id));
        return [...prev, ...uniqueIncoming];
      });
      setHasMore(Boolean(data.hasMore));
      setOffset((prev) => prev + 20);
    } catch {
      setFetchError('Network error while loading more places.');
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleTag = (tagId: string) => {
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((t) => t !== tagId) : [...prev, tagId]
    );
  };

  const handleOpenSaveModal = (place: Place) => {
    if (!accessToken) {
      window.location.href = '/login';
      return;
    }
    setSavingTarget({ id: place.id, name: place.name });
  };

  const isCustomLocation = !PRESET_LOCATIONS.some((p) => p.label === locationLabel);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-stone-200 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold tracking-tight text-rose-600">YatraPulse</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 font-medium">
              Nepal
            </span>
          </div>

          {/* Location & Account Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            <form onSubmit={handleLocationSearch} className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                aria-label="Search town or neighborhood in Nepal"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search town in Nepal..."
                className="pl-8 pr-3 py-1.5 rounded-full border border-stone-300 bg-white text-sm w-44 sm:w-52 focus:outline-none focus:border-rose-500"
              />
              {searchingLocation && (
                <span className="text-[10px] text-stone-500 ml-1.5">Searching...</span>
              )}
            </form>

            <button
              type="button"
              onClick={handleNearMe}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-600 text-white text-sm font-medium hover:bg-rose-700 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              Near Me
            </button>

            <select
              aria-label="Select area"
              value={locationLabel}
              onChange={(e) => {
                setLocationNotice(null);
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
              {isCustomLocation && (
                <option value={locationLabel}>📍 {locationLabel}</option>
              )}
            </select>

            <select
              aria-label="Select search radius"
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

            {isAdmin && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-100 text-amber-900 text-sm font-semibold hover:bg-amber-200"
              >
                <Shield className="w-3.5 h-3.5" />
                Admin
              </Link>
            )}

            {user ? (
              <button
                type="button"
                onClick={() => void signOut()}
                title={user.email || 'Signed in'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-200 text-stone-800 text-sm font-medium hover:bg-stone-300 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            ) : (
              <Link
                href="/login"
                className="px-3 py-1.5 rounded-full bg-stone-900 text-white text-sm font-medium hover:bg-stone-800"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>

        {/* Location Notice Banner */}
        {locationNotice && (
          <div className="max-w-7xl mx-auto mt-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
            <span>{locationNotice}</span>
            <button
              type="button"
              onClick={() => setLocationNotice(null)}
              className="font-semibold hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Category & Tag Filters */}
        <div className="max-w-7xl mx-auto mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategory('')}
            className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
              category === ''
                ? 'bg-stone-900 text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            All
          </button>
          {PLACE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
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

          {AMENITY_TAGS.map((tag) => {
            const Icon = tag.icon;
            const active = selectedTags.includes(tag.id);
            return (
              <button
                key={tag.id}
                type="button"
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
              type="button"
              onClick={() => setViewMode(viewMode === 'map' ? 'feed' : 'map')}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-stone-900 text-white text-xs font-medium cursor-pointer"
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
                : fetchError
                ? 'Connection issue'
                : feedTab === 'places'
                ? `${places.length} places near ${locationLabel}`
                : `${pulsePosts.length} recent updates near ${locationLabel}`}
            </h1>
            <div className="inline-flex rounded-full bg-stone-200 p-0.5">
              <button
                type="button"
                onClick={() => setFeedTab('places')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                  feedTab === 'places' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                }`}
              >
                Places
              </button>
              <button
                type="button"
                onClick={() => setFeedTab('pulse')}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                  feedTab === 'pulse' ? 'bg-white text-rose-600 shadow-sm' : 'text-stone-600'
                }`}
              >
                Recent Updates
              </button>
            </div>
          </div>

          {fetchError ? (
            <div className="p-6 bg-red-50 rounded-2xl border border-red-200 text-center space-y-3">
              <AlertCircle className="w-7 h-7 text-red-500 mx-auto" />
              <div>
                <p className="text-sm font-semibold text-red-900">Could not load discovery data</p>
                <p className="text-xs text-red-700 mt-1">{fetchError}</p>
              </div>
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            </div>
          ) : loading ? (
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
            pulsePosts.length === 0 ? (
              <div className="p-8 text-center bg-white rounded-2xl border border-stone-200">
                <p className="text-sm font-medium text-stone-700">No updates posted in this area yet.</p>
                <p className="text-xs text-stone-500 mt-1">
                  Switch to Places or try a larger radius.
                </p>
              </div>
            ) : (
              pulsePosts.map((post) => {
                const postDistance = formatDistance(post.distance_meters);
                return (
                  <article
                    key={post.id}
                    className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/places/${post.places.slug}`} className="hover:underline">
                        <p className="text-sm font-bold text-stone-900">{post.places.name}</p>
                        <p className="text-[11px] text-stone-500">
                          {post.places.neighborhood ? `${post.places.neighborhood}, ` : ''}
                          {post.places.city}
                          {postDistance ? ` • ${postDistance}` : ''}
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
                );
              })
            )
          ) : places.length === 0 ? (
            <div className="p-8 text-center bg-white rounded-2xl border border-stone-200">
              <MapPin className="w-8 h-8 text-stone-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-stone-700">No places found in this radius.</p>
              <p className="text-xs text-stone-500 mt-1">
                Try increasing the radius or clearing active filters.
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
            places.map((place) => {
              const distanceLabel = formatDistance(place.distance_meters);
              const waHref = formatWhatsAppHref(place.whatsapp);
              const telHref = formatTelHref(place.phone);

              return (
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
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] uppercase tracking-wider font-semibold text-rose-600">
                            {formatCategoryLabel(place.category)} • {place.price_tier}
                          </span>
                          {place.is_verified && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" /> Verified
                            </span>
                          )}
                        </div>
                        <Link href={`/places/${place.slug}`} className="hover:underline">
                          <h2 className="text-lg font-bold text-stone-900">{place.name}</h2>
                        </Link>
                        <p className="text-xs text-stone-500">
                          {place.neighborhood ? `${place.neighborhood}, ` : ''}
                          {place.city}
                          {distanceLabel ? ` • ${distanceLabel}` : ''}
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
                            #{tag.replace(/_/g, ' ')}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Direct Actions */}
                    <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-stone-100">
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-medium hover:bg-stone-800"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Directions
                      </a>
                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                      )}
                      {telHref && (
                        <a
                          href={telHref}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 text-xs font-medium hover:bg-stone-100"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          Call
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenSaveModal(place)}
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
              );
            })
          )}

          {feedTab === 'places' && hasMore && !loading && !fetchError && (
            <button
              type="button"
              disabled={loadingMore}
              onClick={loadMorePlaces}
              className="w-full py-2.5 rounded-xl border border-stone-300 bg-white text-sm font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-50 cursor-pointer"
            >
              {loadingMore ? 'Loading more...' : 'Load More Places'}
            </button>
          )}
        </section>

        {/* Map Column */}
        <section
          className={`lg:col-span-6 lg:sticky lg:top-32 lg:h-[calc(100vh-9rem)] ${
            viewMode === 'feed' ? 'hidden lg:block' : 'block h-[70vh]'
          }`}
        >
          <MapView
            center={[coords.lng, coords.lat]}
            places={places}
            visible={viewMode !== 'feed'}
          />
        </section>
      </main>

      {/* ODbL / OpenStreetMap Attribution Footer */}
      <footer className="border-t border-stone-200 bg-white py-3 px-4 text-center text-[11px] text-stone-500">
        YatraPulse Nepal • Direct hospitality discovery with zero booking commissions • Map & place data{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
          className="underline hover:text-stone-700"
        >
          © OpenStreetMap contributors (ODbL)
        </a>
      </footer>

      {savingTarget && accessToken && (
        <SaveToBoardModal
          placeId={savingTarget.id}
          placeName={savingTarget.name}
          accessToken={accessToken}
          boards={userBoards}
          onClose={() => setSavingTarget(null)}
          onBoardsUpdated={loadUserBoards}
        />
      )}
    </div>
  );
}

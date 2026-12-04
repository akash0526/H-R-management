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
  Globe,
  X,
} from 'lucide-react';
import MapView, { PlacePin } from '@/components/MapView';
import SaveToBoardModal, { UserBoardSummary } from '@/components/SaveToBoardModal';
import { buildApiUrl } from '@/lib/api';
import {
  AMENITY_TAGS,
  PLACE_CATEGORIES,
  formatCategoryLabel,
  formatDistance,
  formatTelHref,
  formatWhatsAppHref,
} from '@/lib/constants';
import {
  NEPAL_CENTER,
  NEPAL_DISTRICTS,
  NEPAL_HUB_PRESETS,
  NEPAL_PROVINCES,
  NepalHubPreset,
  getZoomForRadius,
} from '@/lib/nepalRegions';
import { useAuthUser } from '@/lib/useAuthUser';

interface Place extends PlacePin {
  description?: string;
  city: string;
  district?: string;
  province?: string;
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
    district?: string;
    province?: string;
  };
}

interface RegionDirectory {
  provinces: { name: string; placeCount?: number }[];
  districts: { name: string; province: string; placeCount?: number }[];
}

export default function HomePage() {
  const { user, accessToken, isAdmin, signOut } = useAuthUser();

  // Default to All-Nepal view or quick hub — let's start on All Nepal or Butwal/Pokhara?
  // Starting on All Nepal (radius=0) immediately showcases nationwide coverage across all 7 provinces!
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: NEPAL_CENTER.lat,
    lng: NEPAL_CENTER.lng,
  });
  const [mapZoom, setMapZoom] = useState<number>(NEPAL_CENTER.zoom);
  const [locationLabel, setLocationLabel] = useState<string>('All Nepal (7 Provinces)');
  const [selectedHubLabel, setSelectedHubLabel] = useState<string>('ALL_NEPAL');

  // radius === 0 means "Entire Region / Nationwide" (sends radius=0 -> radius_meters=null)
  const [radius, setRadius] = useState<number>(0);
  const [selectedProvince, setSelectedProvince] = useState<string>('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');
  const [keywordInput, setKeywordInput] = useState<string>('');
  const [appliedKeyword, setAppliedKeyword] = useState<string>('');

  const [category, setCategory] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  const [places, setPlaces] = useState<Place[]>([]);
  const [totalMatched, setTotalMatched] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  const [pulsePosts, setPulsePosts] = useState<NearbyPost[]>([]);
  const [feedTab, setFeedTab] = useState<'places' | 'pulse'>('places');
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [dataMode, setDataMode] = useState<'supabase' | 'local_seed' | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [regionStats, setRegionStats] = useState<RegionDirectory | null>(null);
  const [viewMode, setViewMode] = useState<'split' | 'feed' | 'map'>('split');
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const [userBoards, setUserBoards] = useState<UserBoardSummary[]>([]);
  const [savingTarget, setSavingTarget] = useState<{ id: string; name: string } | null>(null);

  // Load 7-Province & 77-District directory counts
  useEffect(() => {
    fetch(buildApiUrl('/api/regions'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.provinces && data?.districts) {
          setRegionStats(data);
        }
      })
      .catch(() => {});
  }, []);

  const provinceCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of regionStats?.provinces || []) {
      if (typeof p.placeCount === 'number') map[p.name] = p.placeCount;
    }
    return map;
  }, [regionStats]);

  const districtCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const d of regionStats?.districts || []) {
      if (typeof d.placeCount === 'number') map[d.name] = d.placeCount;
    }
    return map;
  }, [regionStats]);

  const visibleDistricts = useMemo(() => {
    if (!selectedProvince) return NEPAL_DISTRICTS;
    return NEPAL_DISTRICTS.filter((d) => d.province === selectedProvince);
  }, [selectedProvince]);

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
      // Non-blocking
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

  const buildQueryParams = useCallback(
    (pageLimit: number, pageOffset: number) => {
      const params = new URLSearchParams({
        lat: coords.lat.toString(),
        lng: coords.lng.toString(),
        radius: radius.toString(),
        limit: pageLimit.toString(),
        offset: pageOffset.toString(),
      });
      if (radius === 0) params.set('scope', 'all');
      if (selectedProvince) params.set('province', selectedProvince);
      if (selectedDistrict) params.set('district', selectedDistrict);
      if (appliedKeyword) params.set('q', appliedKeyword);
      if (category) params.set('category', category);
      if (selectedTags.length > 0) params.set('tags', selectedTags.join(','));
      return params;
    },
    [
      coords.lat,
      coords.lng,
      radius,
      selectedProvince,
      selectedDistrict,
      appliedKeyword,
      category,
      selectedTags,
    ]
  );

  useEffect(() => {
    const controller = new AbortController();

    const fetchNearby = async () => {
      setLoading(true);
      setFetchError(null);
      try {
        const params = buildQueryParams(24, 0);

        const res = await fetch(buildApiUrl(`/api/places/nearby?${params.toString()}`), {
          signal: controller.signal,
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || `Request failed (${res.status})`);
        }
        const data = await res.json();
        setPlaces(data.places || []);
        setTotalMatched(typeof data.totalMatched === 'number' ? data.totalMatched : null);
        setHasMore(Boolean(data.hasMore));
        setDataMode(data.dataMode === 'local_seed' ? 'local_seed' : 'supabase');
        setOffset(24);

        if (feedTab === 'pulse') {
          const pulseParams = buildQueryParams(30, 0);
          const pulseRes = await fetch(
            buildApiUrl(`/api/posts/nearby?${pulseParams.toString()}`),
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
  }, [buildQueryParams, feedTab, retryNonce]);

  const selectAllNepal = () => {
    setLocationNotice(null);
    setSelectedProvince('');
    setSelectedDistrict('');
    setSelectedHubLabel('ALL_NEPAL');
    setRadius(0);
    setCoords({ lat: NEPAL_CENTER.lat, lng: NEPAL_CENTER.lng });
    setMapZoom(NEPAL_CENTER.zoom);
    setLocationLabel('All Nepal (7 Provinces)');
  };

  const handleSelectProvince = (provName: string) => {
    setLocationNotice(null);
    if (!provName) {
      selectAllNepal();
      return;
    }
    const prov = NEPAL_PROVINCES.find((p) => p.name === provName);
    setSelectedProvince(provName);
    setSelectedDistrict('');
    setSelectedHubLabel('');
    setRadius(0);
    if (prov) {
      setCoords({ lat: prov.lat, lng: prov.lng });
      setMapZoom(prov.zoom);
      setLocationLabel(`${prov.name} Province`);
    }
  };

  const handleSelectDistrict = (distName: string) => {
    setLocationNotice(null);
    if (!distName) {
      if (selectedProvince) {
        handleSelectProvince(selectedProvince);
      } else {
        selectAllNepal();
      }
      return;
    }
    const dist = NEPAL_DISTRICTS.find((d) => d.name === distName);
    if (!dist) return;
    setSelectedProvince(dist.province);
    setSelectedDistrict(dist.name);
    setSelectedHubLabel('');
    setRadius(0);
    setCoords({ lat: dist.lat, lng: dist.lng });
    setMapZoom(10.3);
    setLocationLabel(`${dist.name} District (${dist.province})`);
  };

  const handleSelectHub = (hub: NepalHubPreset) => {
    setLocationNotice(null);
    setSelectedProvince('');
    setSelectedDistrict('');
    setSelectedHubLabel(hub.label);
    setCoords({ lat: hub.lat, lng: hub.lng });
    setRadius(hub.defaultRadius);
    setMapZoom(getZoomForRadius(hub.defaultRadius));
    setLocationLabel(`${hub.label} (${hub.district})`);
  };

  const handleRadiusChange = (nextRadius: number) => {
    setRadius(nextRadius);
    if (nextRadius > 0) {
      setMapZoom(getZoomForRadius(nextRadius));
    } else if (selectedDistrict) {
      setMapZoom(10.3);
    } else if (selectedProvince) {
      const prov = NEPAL_PROVINCES.find((p) => p.name === selectedProvince);
      setMapZoom(prov ? prov.zoom : 8.0);
    } else {
      setMapZoom(NEPAL_CENTER.zoom);
    }
  };

  const handleNearMe = () => {
    setLocationNotice(null);
    if (!navigator.geolocation) {
      setLocationNotice('Your browser does not support GPS location.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSelectedProvince('');
        setSelectedDistrict('');
        setSelectedHubLabel('');
        setRadius(5000);
        setMapZoom(getZoomForRadius(5000));
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocationLabel('Near Me (GPS)');
      },
      (geoErr) => {
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setLocationNotice(
            'Location permission was denied. Enable GPS access or pick any of the 77 districts below.'
          );
        } else {
          setLocationNotice(
            'Could not determine your GPS coordinates. Choose a province, district, or town instead.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keywordInput.trim();
    setLocationNotice(null);

    if (!trimmed) {
      setAppliedKeyword('');
      return;
    }

    // 1. Check if query matches one of Nepal's 77 Districts directly
    const matchedDist = NEPAL_DISTRICTS.find(
      (d) => d.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (matchedDist) {
      setAppliedKeyword('');
      handleSelectDistrict(matchedDist.name);
      return;
    }

    // 2. Check if query matches one of Nepal's 7 Provinces
    const matchedProv = NEPAL_PROVINCES.find(
      (p) =>
        p.name.toLowerCase() === trimmed.toLowerCase() ||
        `${p.name.toLowerCase()} province` === trimmed.toLowerCase()
    );
    if (matchedProv) {
      setAppliedKeyword('');
      handleSelectProvince(matchedProv.name);
      return;
    }

    // 3. Check if query matches a curated travel hub preset
    const matchedHub = NEPAL_HUB_PRESETS.find((h) =>
      h.label.toLowerCase().startsWith(trimmed.toLowerCase())
    );
    if (matchedHub) {
      setAppliedKeyword('');
      handleSelectHub(matchedHub);
      return;
    }

    // 4. Otherwise search all places across the active region (or All Nepal if radius > 0 without filter)
    setSearchingLocation(true);
    setAppliedKeyword(trimmed);
    if (!selectedProvince && !selectedDistrict) {
      setRadius(0);
      setMapZoom(NEPAL_CENTER.zoom);
      setLocationLabel('All Nepal');
    }
    setSearchingLocation(false);
  };

  const clearKeyword = () => {
    setKeywordInput('');
    setAppliedKeyword('');
  };

  const loadMorePlaces = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const params = buildQueryParams(24, offset);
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
      setOffset((prev) => prev + 24);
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

  const hubsByProvince = useMemo(() => {
    return NEPAL_PROVINCES.map((prov) => ({
      province: prov.name,
      hubs: NEPAL_HUB_PRESETS.filter((h) => h.province === prov.name),
    }));
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-stone-200 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={selectAllNepal}
            className="flex items-center gap-2 text-left cursor-pointer"
          >
            <span className="text-xl font-bold tracking-tight text-rose-600">YatraPulse</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
              All 77 Districts • Nepal
            </span>
          </button>

          {/* Search, Hub Jump, GPS & Account Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                aria-label="Search place, town, or district across Nepal"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                placeholder="Place, town, or district..."
                className="pl-8 pr-7 py-1.5 rounded-full border border-stone-300 bg-white text-sm w-48 sm:w-60 focus:outline-none focus:border-rose-500"
              />
              {(keywordInput || appliedKeyword) && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={clearKeyword}
                  className="absolute right-2.5 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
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
              aria-label="Jump to travel hub or destination across Nepal"
              value={selectedHubLabel}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'ALL_NEPAL') {
                  selectAllNepal();
                  return;
                }
                const hub = NEPAL_HUB_PRESETS.find((p) => p.label === val);
                if (hub) handleSelectHub(hub);
              }}
              className="px-3 py-1.5 rounded-full border border-stone-300 bg-white text-sm font-medium max-w-[220px]"
            >
              <option value="ALL_NEPAL">🇳🇵 All Nepal (Nationwide)</option>
              {!selectedHubLabel && <option value="">📍 {locationLabel}</option>}
              {hubsByProvince.map((group) => (
                <optgroup key={group.province} label={`${group.province} Province`}>
                  {group.hubs.map((hub) => (
                    <option key={hub.label} value={hub.label}>
                      {hub.label}
                    </option>
                  ))}
                </optgroup>
              ))}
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

        {/* All-Nepal 7 Provinces + 77 Districts + Radius Explorer */}
        <div className="max-w-7xl mx-auto mt-2.5 pt-2.5 border-t border-stone-100 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={selectAllNepal}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
              !selectedProvince && !selectedDistrict && radius === 0
                ? 'bg-rose-600 text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            <Globe className="w-3 h-3" />
            All Nepal
          </button>

          {NEPAL_PROVINCES.map((prov) => {
            const active = selectedProvince === prov.name;
            const count = provinceCountMap[prov.name];
            return (
              <button
                key={prov.name}
                type="button"
                onClick={() => handleSelectProvince(active && !selectedDistrict ? '' : prov.name)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {prov.name}
                {typeof count === 'number' ? ` (${count})` : ''}
              </button>
            );
          })}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by Nepal district (all 77 districts)"
              value={selectedDistrict}
              onChange={(e) => handleSelectDistrict(e.target.value)}
              className="px-2.5 py-1 rounded-full border border-stone-300 bg-white text-xs font-medium text-stone-800"
            >
              <option value="">
                {selectedProvince
                  ? `All ${visibleDistricts.length} Districts in ${selectedProvince}`
                  : 'All 77 Districts'}
              </option>
              {visibleDistricts.map((d) => {
                const count = districtCountMap[d.name];
                return (
                  <option key={d.name} value={d.name}>
                    {d.name} ({d.headquarters})
                    {typeof count === 'number' ? ` — ${count}` : ''}
                  </option>
                );
              })}
            </select>

            <select
              aria-label="Select search radius"
              value={radius}
              onChange={(e) => handleRadiusChange(Number(e.target.value))}
              className="px-2.5 py-1 rounded-full border border-stone-300 bg-white text-xs font-medium text-stone-800"
            >
              <option value={0}>Entire Region / All Nepal</option>
              <option value={500}>Within 500 m</option>
              <option value={1000}>Within 1 km</option>
              <option value={5000}>Within 5 km</option>
              <option value={15000}>Within 15 km</option>
              <option value={25000}>Within 25 km (Trekking Valley)</option>
              <option value={50000}>Within 50 km (Mountain Corridor)</option>
            </select>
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

        {/* Local Seed Preview Mode Disclosure */}
        {dataMode === 'local_seed' && (
          <div className="max-w-7xl mx-auto mt-2 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-[11px] text-sky-900">
            <strong>All-Nepal Seed Catalog Active:</strong> Browsing 7,384 cleaned hospitality listings across all 7 Provinces of Nepal locally. Connect Supabase in{' '}
            <code className="bg-sky-100 px-1 py-0.5 rounded">backend/.env</code> to enable accounts, Trip Boards, business claims, and live owner updates.
          </div>
        )}

        {/* Category & Tag Filters */}
        <div className="max-w-7xl mx-auto mt-2.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('')}
            className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
              category === ''
                ? 'bg-stone-900 text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            All Types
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
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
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
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-sm font-semibold text-stone-700">
                {loading
                  ? 'Searching Nepal...'
                  : fetchError
                  ? 'Connection issue'
                  : feedTab === 'places'
                  ? totalMatched !== null
                    ? `Showing ${places.length} of ${totalMatched.toLocaleString()} places in ${locationLabel}`
                    : `${places.length} places in ${locationLabel}`
                  : `${pulsePosts.length} recent updates in ${locationLabel}`}
              </h1>
              {appliedKeyword && (
                <p className="text-xs text-rose-600 font-medium mt-0.5">
                  Matching keyword: &ldquo;{appliedKeyword}&rdquo;{' '}
                  <button
                    type="button"
                    onClick={clearKeyword}
                    className="underline text-stone-600 ml-1 cursor-pointer"
                  >
                    Clear
                  </button>
                </p>
              )}
            </div>
            <div className="inline-flex rounded-full bg-stone-200 p-0.5 shrink-0">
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
                <p className="text-sm font-medium text-stone-700">No updates posted in this region yet.</p>
                <p className="text-xs text-stone-500 mt-1">
                  Switch to Places or claim a business listing to post the first live update here.
                </p>
              </div>
            ) : (
              pulsePosts.map((post) => {
                const postDistance = radius > 0 ? formatDistance(post.distance_meters) : '';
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
                          {post.places.district && post.places.district !== post.places.city
                            ? `, ${post.places.district}`
                            : ''}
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
            <div className="p-8 text-center bg-white rounded-2xl border border-stone-200 space-y-3">
              <MapPin className="w-8 h-8 text-stone-400 mx-auto" />
              <div>
                <p className="text-sm font-medium text-stone-700">
                  No matching listings found in {locationLabel}.
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  Try switching radius to &ldquo;Entire Region&rdquo;, clearing filters, or add the first local business in this area!
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {(category || selectedTags.length > 0 || appliedKeyword || radius > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('');
                      setSelectedTags([]);
                      clearKeyword();
                      setRadius(0);
                    }}
                    className="px-4 py-1.5 rounded-full bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 cursor-pointer"
                  >
                    Expand to Entire Region
                  </button>
                )}
                <Link
                  href="/business/new"
                  className="px-4 py-1.5 rounded-full border border-rose-600 text-rose-600 text-xs font-semibold hover:bg-rose-50"
                >
                  + List a Business Here
                </Link>
              </div>
            </div>
          ) : (
            places.map((place) => {
              const distanceLabel = radius > 0 ? formatDistance(place.distance_meters) : '';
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
                          {place.province && (
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                              {place.province}
                            </span>
                          )}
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
                          {place.district && place.district !== place.city
                            ? ` • ${place.district} District`
                            : ''}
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
          className={`lg:col-span-6 lg:sticky lg:top-40 lg:h-[calc(100vh-11rem)] ${
            viewMode === 'feed' ? 'hidden lg:block' : 'block h-[70vh]'
          }`}
        >
          <MapView
            center={[coords.lng, coords.lat]}
            zoom={mapZoom}
            places={places}
            visible={viewMode !== 'feed'}
          />
        </section>
      </main>

      {/* ODbL / OpenStreetMap Attribution Footer */}
      <footer className="border-t border-stone-200 bg-white py-3 px-4 text-center text-[11px] text-stone-500">
        YatraPulse Nepal • Direct hospitality discovery across all 7 Provinces &amp; 77 Districts • Zero booking commissions • Map &amp; place data{' '}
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

'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import maplibregl from 'maplibre-gl';
import { X, ArrowRight } from 'lucide-react';
import { formatCategoryLabel, formatDistance } from '@/lib/constants';

export interface PlacePin {
  id: string;
  name: string;
  slug: string;
  category: string;
  city?: string;
  district?: string;
  province?: string;
  neighborhood?: string;
  lat: number;
  lng: number;
  distance_meters?: number;
}

interface MapViewProps {
  center: [number, number]; // [lng, lat]
  zoom?: number;
  places: PlacePin[];
  visible?: boolean;
  onSelectPlace?: (place: PlacePin) => void;
}

export default function MapView({
  center,
  zoom = 12.8,
  places,
  visible = true,
  onSelectPlace,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const [selected, setSelected] = useState<PlacePin | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center,
      zoom,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Resize canvas when toggled visible on mobile
  useEffect(() => {
    if (!mapRef.current || !visible) return;
    const timer = window.setTimeout(() => {
      mapRef.current?.resize();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [visible]);

  // Re-center and adjust zoom when user switches hub, district, province, or All Nepal
  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.flyTo({ center, zoom, essential: true });
    setSelected(null);
  }, [center[0], center[1], zoom]);

  // Render place markers
  useEffect(() => {
    if (!mapRef.current) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    places.forEach((place) => {
      if (!Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return;

      const el = document.createElement('button');
      el.type = 'button';
      el.setAttribute('aria-label', `Select ${place.name} on map`);
      el.className =
        'px-2.5 py-1 rounded-full bg-rose-600 text-white text-xs font-semibold shadow-md border-2 border-white hover:scale-105 transition-transform cursor-pointer max-w-[180px] truncate';
      el.textContent = place.name;
      el.onclick = () => {
        setSelected(place);
        onSelectPlace?.(place);
      };

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([place.lng, place.lat])
        .addTo(mapRef.current!);

      markersRef.current.push(marker);
    });
  }, [places, onSelectPlace]);

  const distanceText = formatDistance(selected?.distance_meters);
  const locationParts = [
    selected?.neighborhood,
    selected?.city,
    selected?.district && selected.district !== selected.city ? selected.district : null,
  ].filter(Boolean);

  return (
    <div className="relative w-full h-full min-h-[400px] rounded-2xl overflow-hidden border border-stone-200">
      <div ref={containerRef} className="w-full h-full" />
      {selected && (
        <div className="absolute bottom-8 left-4 right-4 bg-white/95 backdrop-blur rounded-2xl border border-stone-200 p-4 shadow-lg flex items-center justify-between gap-3 z-10">
          <div className="min-w-0">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-rose-600">
              {formatCategoryLabel(selected.category)}
              {selected.province ? ` • ${selected.province} Province` : ''}
            </span>
            <h3 className="text-sm font-bold text-stone-900 truncate">{selected.name}</h3>
            <p className="text-xs text-stone-500 truncate">
              {locationParts.join(', ')}
              {locationParts.length > 0 && distanceText ? ' • ' : ''}
              {distanceText}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/places/${selected.slug}`}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
            >
              View
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              aria-label="Close map preview"
              onClick={() => setSelected(null)}
              className="p-1.5 rounded-full hover:bg-stone-100 text-stone-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import maplibregl from 'maplibre-gl';
import { X, ArrowRight } from 'lucide-react';

export interface PlacePin {
  id: string;
  name: string;
  slug: string;
  category: string;
  neighborhood?: string;
  lat: number;
  lng: number;
  distance_meters?: number;
}

interface MapViewProps {
  center: [number, number]; // [lng, lat]
  places: PlacePin[];
  onSelectPlace?: (place: PlacePin) => void;
}

export default function MapView({ center, places, onSelectPlace }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const [selected, setSelected] = useState<PlacePin | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      // 100% free OpenFreeMap style (no API key required)
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center,
      zoom: 13.5,
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Re-center when user changes location
  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.flyTo({ center, zoom: 13.5, essential: true });
  }, [center]);

  // Render place markers
  useEffect(() => {
    if (!mapRef.current) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    places.forEach((place) => {
      const el = document.createElement('button');
      el.className =
        'px-2.5 py-1 rounded-full bg-rose-600 text-white text-xs font-semibold shadow-md border-2 border-white hover:scale-105 transition-transform cursor-pointer';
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

  return (
    <div className="relative w-full h-full min-h-[400px] rounded-2xl overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />
      {selected && (
        <div className="absolute bottom-4 left-4 right-4 bg-white/95 backdrop-blur rounded-2xl border border-stone-200 p-4 shadow-lg flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] uppercase tracking-wider font-semibold text-rose-600">
              {selected.category}
            </span>
            <h3 className="text-sm font-bold text-stone-900">{selected.name}</h3>
            <p className="text-xs text-stone-500">
              {selected.neighborhood || ''}
              {selected.distance_meters !== undefined
                ? ` • ${(selected.distance_meters / 1000).toFixed(1)} km away`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/places/${selected.slug}`}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
            >
              View
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <button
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

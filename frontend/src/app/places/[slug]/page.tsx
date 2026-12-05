import Link from 'next/link';
import type { Metadata } from 'next';
import {
  ArrowLeft,
  MapPin,
  MessageCircle,
  Phone,
  Calendar,
  CheckCircle2,
  Navigation,
} from 'lucide-react';
import PlaceOwnerPanel from '@/components/PlaceOwnerPanel';
import DeletePostButton from '@/components/DeletePostButton';
import ClaimPlaceButton from '@/components/ClaimPlaceButton';
import ReportPlaceButton from '@/components/ReportPlaceButton';
import { buildApiUrl } from '@/lib/api';
import {
  formatCategoryLabel,
  formatTelHref,
  formatWhatsAppHref,
} from '@/lib/constants';

interface Post {
  id: string;
  author_id?: string | null;
  post_type: 'update' | 'special' | 'event' | 'vibe';
  caption: string;
  media_urls: string[];
  event_date?: string;
  created_at: string;
}

interface PlaceDetail {
  id: string;
  owner_id?: string | null;
  name: string;
  slug: string;
  category: string;
  description?: string;
  province?: string | null;
  district?: string | null;
  city: string;
  neighborhood?: string;
  address?: string;
  price_tier: string;
  tags: string[];
  whatsapp?: string;
  phone?: string;
  cover_image_url?: string;
  lat?: number | null;
  lng?: number | null;
  is_claimed?: boolean;
  is_verified?: boolean;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await fetch(buildApiUrl(`/api/places/${encodeURIComponent(slug)}`), {
      cache: 'no-store',
    });
    if (!res.ok) {
      return { title: 'Place not found · YatraPulse' };
    }
    const data = await res.json();
    const place = data.place as { name: string; city?: string; description?: string; cover_image_url?: string };
    const title = `${place.name}${place.city ? ` · ${place.city}` : ''} · YatraPulse`;
    const description =
      place.description ||
      `${place.name}${place.city ? ` in ${place.city}` : ''}, Nepal. Hotels, cafes and restaurants on YatraPulse.`;
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        images: place.cover_image_url ? [place.cover_image_url] : undefined,
      },
    };
  } catch {
    return { title: 'YatraPulse' };
  }
}

export default async function PlaceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let place: PlaceDetail | null = null;
  let posts: Post[] = [];
  let loadFailed = false;

  try {
    const res = await fetch(buildApiUrl(`/api/places/${encodeURIComponent(slug)}`), {
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json();
      place = data.place;
      posts = data.posts || [];
    } else if (res.status >= 500) {
      loadFailed = true;
    }
  } catch (err) {
    loadFailed = true;
    console.error('Failed to load place:', err);
  }

  if (!place) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-xl font-bold text-stone-800">
          {loadFailed ? 'Could not load listing' : 'Place not found'}
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          {loadFailed
            ? 'The backend API or database could not be reached right now.'
            : 'This listing may have been moved or does not exist.'}
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-600 text-white text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Discover
        </Link>
      </div>
    );
  }

  const waHref = formatWhatsAppHref(place.whatsapp);
  const telHref = formatTelHref(place.phone);
  const hasCoords =
    place.lat !== undefined &&
    place.lat !== null &&
    place.lng !== undefined &&
    place.lng !== null &&
    Number.isFinite(place.lat) &&
    Number.isFinite(place.lng);

  return (
    <div className="min-h-screen bg-stone-50 pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-stone-200 px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700 hover:text-stone-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Discover
          </Link>
          <span className="text-sm font-bold text-rose-600">YatraPulse</span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 space-y-6">
        {/* Hero Card */}
        <section className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm">
          {place.cover_image_url && (
            <img
              src={place.cover_image_url}
              alt={place.name}
              className="w-full h-64 object-cover"
            />
          )}
          <div className="p-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs uppercase tracking-wider font-semibold text-rose-600">
                {formatCategoryLabel(place.category)} • {place.price_tier}
              </span>
              {place.is_verified ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified Business
                </span>
              ) : place.is_claimed ? (
                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700">
                  Owner Managed (Unverified)
                </span>
              ) : (
                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  Unclaimed Listing
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold text-stone-900 mt-1.5">{place.name}</h1>
            <p className="text-sm text-stone-500 mt-1 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>
                {place.neighborhood ? `${place.neighborhood}, ` : ''}
                {place.city}
                {place.district && place.district !== place.city
                  ? `, ${place.district} District`
                  : ''}
                {place.province ? ` • ${place.province} Province` : ''}
                {place.address ? ` — ${place.address}` : ''}
              </span>
            </p>

            {place.description && (
              <p className="text-sm text-stone-700 mt-4 leading-relaxed whitespace-pre-line">
                {place.description}
              </p>
            )}

            {place.tags?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-4">
                {place.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-xs px-2.5 py-1 rounded-full bg-stone-100 text-stone-700"
                  >
                    #{tag.replace(/_/g, ' ')}
                  </span>
                ))}
              </div>
            )}

            {/* Direct Contact & Directions Actions */}
            <div className="flex flex-wrap items-center gap-2 mt-6 pt-4 border-t border-stone-100">
              {hasCoords && (
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 text-white text-sm font-medium hover:bg-stone-800"
                >
                  <Navigation className="w-4 h-4" />
                  Directions
                </a>
              )}
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
                >
                  <MessageCircle className="w-4 h-4" />
                  Message on WhatsApp
                </a>
              )}
              {telHref && (
                <a
                  href={telHref}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 text-stone-800 text-sm font-medium hover:bg-stone-100"
                >
                  <Phone className="w-4 h-4" />
                  Call
                </a>
              )}
            </div>

            {!place.is_claimed && <ClaimPlaceButton placeId={place.id} />}
            <ReportPlaceButton placeId={place.id} />
          </div>
        </section>

        {/* Owner-Only Edit & Post Panel (hidden for non-owners) */}
        <PlaceOwnerPanel place={place} />

        {/* Business Social Feed */}
        <section className="space-y-4">
          <h2 className="text-base font-bold text-stone-800">
            Latest Updates & Specials ({posts.length})
          </h2>

          {posts.length === 0 ? (
            <div className="p-8 text-center bg-white rounded-2xl border border-stone-200 text-sm text-stone-500">
              No updates posted by this business yet.
            </div>
          ) : (
            posts.map((post) => (
              <article
                key={post.id}
                className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
                    {post.post_type}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-stone-400">
                      {new Date(post.created_at).toLocaleDateString()}
                    </span>
                    <DeletePostButton
                      postId={post.id}
                      authorId={post.author_id}
                      placeOwnerId={place.owner_id}
                    />
                  </div>
                </div>

                <p className="text-sm text-stone-800 whitespace-pre-line">{post.caption}</p>

                {post.event_date && (
                  <p className="text-xs text-rose-600 font-medium flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Event: {new Date(post.event_date).toLocaleString()}
                  </p>
                )}

                {post.media_urls?.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {post.media_urls.map((url, idx) => (
                      <img
                        key={idx}
                        src={url}
                        alt={`${place.name} update photo ${idx + 1}`}
                        className="w-full h-48 object-cover rounded-xl"
                      />
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      </main>
    </div>
  );
}

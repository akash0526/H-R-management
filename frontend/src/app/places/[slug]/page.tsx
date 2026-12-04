import Link from 'next/link';
import { ArrowLeft, MapPin, MessageCircle, Phone, Calendar } from 'lucide-react';
import CreatePostForm from '@/components/CreatePostForm';
import ClaimPlaceButton from '@/components/ClaimPlaceButton';
import ReportPlaceButton from '@/components/ReportPlaceButton';

interface Post {
  id: string;
  post_type: 'update' | 'special' | 'event' | 'vibe';
  caption: string;
  media_urls: string[];
  event_date?: string;
  created_at: string;
}

interface PlaceDetail {
  id: string;
  name: string;
  slug: string;
  category: string;
  description?: string;
  city: string;
  neighborhood?: string;
  address?: string;
  price_tier: string;
  tags: string[];
  whatsapp?: string;
  phone?: string;
  cover_image_url?: string;
  is_claimed?: boolean;
}

export default async function PlaceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

  let place: PlaceDetail | null = null;
  let posts: Post[] = [];

  try {
    const res = await fetch(`${apiUrl}/api/places/${slug}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      place = data.place;
      posts = data.posts || [];
    }
  } catch (err) {
    console.error('Failed to load place:', err);
  }

  if (!place) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-xl font-bold text-stone-800">Place not found</h1>
        <p className="text-sm text-stone-500 mt-1">
          Make sure your backend is running or check the URL.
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

  return (
    <div className="min-h-screen bg-stone-50 pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-stone-200 px-4 py-3">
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
            <span className="text-xs uppercase tracking-wider font-semibold text-rose-600">
              {place.category} • {place.price_tier}
            </span>
            <h1 className="text-2xl font-bold text-stone-900 mt-1">{place.name}</h1>
            <p className="text-sm text-stone-500 mt-0.5 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              {place.neighborhood ? `${place.neighborhood}, ` : ''}
              {place.city}
              {place.address ? ` — ${place.address}` : ''}
            </p>

            {place.description && (
              <p className="text-sm text-stone-700 mt-4 leading-relaxed">{place.description}</p>
            )}

            {place.tags?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-4">
                {place.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-xs px-2.5 py-1 rounded-full bg-stone-100 text-stone-700"
                  >
                    #{tag.replace('_', ' ')}
                  </span>
                ))}
              </div>
            )}

            {/* Direct Contact Actions */}
            <div className="flex flex-wrap items-center gap-2 mt-6 pt-4 border-t border-stone-100">
              {place.whatsapp && (
                <a
                  href={`https://wa.me/${place.whatsapp.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
                >
                  <MessageCircle className="w-4 h-4" />
                  Message on WhatsApp
                </a>
              )}
              {place.phone && (
                <a
                  href={`tel:${place.phone}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 text-stone-800 text-sm font-medium hover:bg-stone-100"
                >
                  <Phone className="w-4 h-4" />
                  Call
                </a>
              )}
            </div>

            {place.is_claimed === false && <ClaimPlaceButton placeId={place.id} />}
            <ReportPlaceButton placeId={place.id} />
          </div>
        </section>

        {/* Business Social Feed */}
        <section className="space-y-4">
          <CreatePostForm placeId={place.id} />

          <h2 className="text-base font-bold text-stone-800">
            Latest Updates & Specials ({posts.length})
          </h2>

          {posts.length === 0 ? (
            <div className="p-8 text-center bg-white rounded-2xl border border-stone-200 text-sm text-stone-500">
              No posts from this place yet.
            </div>
          ) : (
            posts.map((post) => (
              <article
                key={post.id}
                className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
                    {post.post_type}
                  </span>
                  <span className="text-xs text-stone-400">
                    {new Date(post.created_at).toLocaleDateString()}
                  </span>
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
                        alt="Post media"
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

import Link from 'next/link';
import { ArrowLeft, MapPin, MessageCircle, Phone } from 'lucide-react';
import { buildApiUrl } from '@/lib/api';
import {
  formatCategoryLabel,
  formatTelHref,
  formatWhatsAppHref,
} from '@/lib/constants';

interface BoardPlace {
  id: string;
  name: string;
  slug: string;
  category: string;
  city: string;
  neighborhood?: string;
  cover_image_url?: string;
  whatsapp?: string;
  phone?: string;
}

interface BoardData {
  id: string;
  title: string;
  saved_list_items: { place_id: string; places: BoardPlace }[];
}

export default async function PublicBoardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let board: BoardData | null = null;
  try {
    const res = await fetch(buildApiUrl(`/api/boards/${encodeURIComponent(id)}`), {
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json();
      board = data.board;
    }
  } catch (err) {
    console.error('Failed to load public board:', err);
  }

  if (!board) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-xl font-bold text-stone-800">Trip Board not found or private</h1>
        <p className="text-xs text-stone-500 mt-1">
          The owner may have made this Trip Board private or removed it.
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
      <header className="bg-white border-b border-stone-200 px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700"
          >
            <ArrowLeft className="w-4 h-4" />
            Discover
          </Link>
          <span className="text-sm font-bold text-rose-600">YatraPulse Trip Board</span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 mt-4 space-y-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-6">
          <h1 className="text-2xl font-bold text-stone-900">{board.title}</h1>
          <p className="text-xs text-stone-500 mt-1">
            {board.saved_list_items?.length || 0} curated places in Nepal
          </p>
        </div>

        <div className="space-y-3">
          {board.saved_list_items?.map((item) => {
            const p = item.places;
            if (!p) return null;
            const waHref = formatWhatsAppHref(p.whatsapp);
            const telHref = formatTelHref(p.phone);

            return (
              <div
                key={p.id}
                className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-rose-600">
                    {formatCategoryLabel(p.category)}
                  </span>
                  <Link href={`/places/${p.slug}`} className="hover:underline block">
                    <h2 className="text-base font-bold text-stone-900">{p.name}</h2>
                  </Link>
                  <p className="text-xs text-stone-500 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3" />
                    {p.neighborhood ? `${p.neighborhood}, ` : ''}
                    {p.city}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  )}
                  {telHref && (
                    <a
                      href={telHref}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 text-xs font-medium"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}

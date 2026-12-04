'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bookmark, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface SavedPlace {
  id: string;
  name: string;
  slug: string;
  category: string;
  city: string;
  neighborhood?: string;
}

interface SavedList {
  id: string;
  title: string;
  is_public: boolean;
  saved_list_items: { place_id: string; places: SavedPlace }[];
}

export default function SavedBoardsPage() {
  const [lists, setLists] = useState<SavedList[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [loading, setLoading] = useState(true);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

  const fetchLists = async () => {
    setLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setLoading(false);
        return;
      }

      const res = await fetch(`${apiUrl}/api/lists`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const fetched = data.lists || [];
        setLists(fetched);
        localStorage.removeItem('yatrapulse_saved_boards');
      }
    } catch (err) {
      console.error('Failed to load saved lists:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    localStorage.removeItem('yatrapulse_saved_boards');
    fetchLists();
  }, []);

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return;

    const res = await fetch(`${apiUrl}/api/lists`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ title: newTitle.trim() }),
    });

    if (res.ok) {
      setNewTitle('');
      fetchLists();
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 pb-16">
      <header className="bg-white border-b border-stone-200 px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700">
            <ArrowLeft className="w-4 h-4" />
            Discover
          </Link>
          <span className="text-sm font-bold text-rose-600">Saved Trip Boards</span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 mt-4 space-y-6">
        {/* Create New Board */}
        <form onSubmit={handleCreateList} className="flex gap-2">
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="New Trip Board (e.g. Pokhara 3-Day Food Trail)"
            className="flex-1 px-4 py-2 rounded-xl border border-stone-300 bg-white text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create
          </button>
        </form>

        {loading ? (
          <p className="text-sm text-stone-500">Loading your boards...</p>
        ) : lists.length === 0 ? (
          <div className="p-8 text-center bg-white rounded-2xl border border-stone-200">
            <Bookmark className="w-8 h-8 text-stone-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-stone-700">No Trip Boards yet.</p>
            <p className="text-xs text-stone-500 mt-1">
              Create a board above to start saving your favorite hotels and restaurants.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {lists.map((list) => (
              <div key={list.id} className="bg-white rounded-2xl border border-stone-200 p-5">
                <h2 className="text-base font-bold text-stone-900">{list.title}</h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  {list.saved_list_items?.length || 0} saved places
                </p>

                {list.saved_list_items?.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {list.saved_list_items.map((item) => (
                      <Link
                        key={item.place_id}
                        href={`/places/${item.places.slug}`}
                        className="block p-3 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200"
                      >
                        <p className="text-sm font-semibold text-stone-900">{item.places.name}</p>
                        <p className="text-xs text-stone-500">
                          {item.places.category} • {item.places.neighborhood ? `${item.places.neighborhood}, ` : ''}
                          {item.places.city}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

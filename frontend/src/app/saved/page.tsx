'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bookmark,
  Plus,
  Globe,
  Lock,
  Share2,
  Trash2,
  X,
  ExternalLink,
} from 'lucide-react';
import { buildApiUrl } from '@/lib/api';
import { formatCategoryLabel } from '@/lib/constants';
import { useAuthUser } from '@/lib/useAuthUser';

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
  const { user, accessToken, loading: authLoading } = useAuthUser();

  const [lists, setLists] = useState<SavedList[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newIsPublic, setNewIsPublic] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchLists = useCallback(async () => {
    if (!accessToken) {
      setLists([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(buildApiUrl('/api/lists'), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Could not load your Trip Boards.');
      }
      const data = await res.json();
      setLists(data.lists || []);
      localStorage.removeItem('yatrapulse_saved_boards');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load Trip Boards.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    localStorage.removeItem('yatrapulse_saved_boards');
    if (!authLoading) {
      void fetchLists();
    }
  }, [authLoading, fetchLists]);

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !accessToken) return;
    setError(null);

    try {
      const res = await fetch(buildApiUrl('/api/lists'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ title: newTitle.trim(), is_public: newIsPublic }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not create Trip Board.');
        return;
      }

      setNewTitle('');
      setNewIsPublic(false);
      await fetchLists();
    } catch {
      setError('Network error while creating board.');
    }
  };

  const handleTogglePrivacy = async (list: SavedList) => {
    if (!accessToken) return;
    setError(null);
    try {
      const res = await fetch(buildApiUrl(`/api/lists/${list.id}`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ is_public: !list.is_public }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Could not update privacy setting.');
        return;
      }
      await fetchLists();
    } catch {
      setError('Network error while updating board privacy.');
    }
  };

  const handleRemoveItem = async (listId: string, placeId: string) => {
    if (!accessToken) return;
    try {
      const res = await fetch(buildApiUrl(`/api/lists/${listId}/items/${placeId}`), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        await fetchLists();
      }
    } catch {
      setError('Could not remove saved place.');
    }
  };

  const handleDeleteBoard = async (listId: string) => {
    if (!accessToken) return;
    if (!window.confirm('Delete this Trip Board? Its saved places will be removed from it. This cannot be undone.')) return;
    try {
      const res = await fetch(buildApiUrl(`/api/lists/${listId}`), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        await fetchLists();
      }
    } catch {
      setError('Could not delete board.');
    }
  };

  const handleCopyShareLink = async (boardId: string) => {
    const shareUrl = `${window.location.origin}/board/${boardId}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(boardId);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      window.prompt('Copy your public Trip Board link:', shareUrl);
    }
  };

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
          <span className="text-sm font-bold text-rose-600">Saved Trip Boards</span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 mt-4 space-y-6">
        {authLoading ? (
          <p className="text-sm text-stone-500">Checking your account...</p>
        ) : !user ? (
          <div className="p-8 text-center bg-white rounded-2xl border border-stone-200 space-y-3">
            <Bookmark className="w-8 h-8 text-stone-400 mx-auto" />
            <p className="text-base font-bold text-stone-800">Sign in to use Trip Boards</p>
            <p className="text-xs text-stone-500">
              Curate private lists or shareable Nepal food & stay trails once signed in.
            </p>
            <Link
              href="/login"
              className="inline-flex px-4 py-2 rounded-full bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700"
            >
              Sign In
            </Link>
          </div>
        ) : (
          <>
            {/* Create New Board */}
            <form
              onSubmit={handleCreateList}
              className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3"
            >
              <div className="flex flex-wrap gap-2">
                <input
                  value={newTitle}
                  maxLength={120}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="New Trip Board (e.g. Pokhara 3-Day Food Trail)"
                  className="flex-1 min-w-[200px] px-4 py-2 rounded-xl border border-stone-300 bg-white text-sm"
                />
                <button
                  type="submit"
                  disabled={!newTitle.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create Board
                </button>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-stone-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newIsPublic}
                  onChange={(e) => setNewIsPublic(e.target.checked)}
                  className="rounded border-stone-300"
                />
                Make this board public so anyone with the link can view it (defaults to private)
              </label>
            </form>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            {loading ? (
              <p className="text-sm text-stone-500">Loading your boards...</p>
            ) : lists.length === 0 ? (
              <div className="p-8 text-center bg-white rounded-2xl border border-stone-200">
                <Bookmark className="w-8 h-8 text-stone-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-stone-700">No Trip Boards yet.</p>
                <p className="text-xs text-stone-500 mt-1">
                  Create a board above or tap Save on any hotel, cafe, or restaurant card.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {lists.map((list) => (
                  <div
                    key={list.id}
                    className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-base font-bold text-stone-900">{list.title}</h2>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              list.is_public
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-stone-100 text-stone-600'
                            }`}
                          >
                            {list.is_public ? (
                              <>
                                <Globe className="w-3 h-3" /> Public
                              </>
                            ) : (
                              <>
                                <Lock className="w-3 h-3" /> Private
                              </>
                            )}
                          </span>
                        </div>
                        <p className="text-xs text-stone-500 mt-0.5">
                          {list.saved_list_items?.length || 0} saved places
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleTogglePrivacy(list)}
                          className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                        >
                          {list.is_public ? 'Make Private' : 'Make Public'}
                        </button>

                        {list.is_public && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleCopyShareLink(list.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 cursor-pointer"
                            >
                              <Share2 className="w-3 h-3" />
                              {copiedId === list.id ? 'Copied!' : 'Copy Link'}
                            </button>
                            <Link
                              href={`/board/${list.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50"
                            >
                              <ExternalLink className="w-3 h-3" />
                              Preview
                            </Link>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleDeleteBoard(list.id)}
                          title="Delete board"
                          className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {list.saved_list_items?.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-stone-100">
                        {list.saved_list_items.map((item) =>
                          item.places ? (
                            <div
                              key={item.place_id}
                              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-stone-50 border border-stone-200"
                            >
                              <Link
                                href={`/places/${item.places.slug}`}
                                className="hover:underline min-w-0 flex-1"
                              >
                                <p className="text-sm font-semibold text-stone-900 truncate">
                                  {item.places.name}
                                </p>
                                <p className="text-xs text-stone-500">
                                  {formatCategoryLabel(item.places.category)} •{' '}
                                  {item.places.neighborhood ? `${item.places.neighborhood}, ` : ''}
                                  {item.places.city}
                                </p>
                              </Link>
                              <button
                                type="button"
                                onClick={() => void handleRemoveItem(list.id, item.place_id)}
                                title="Remove from board"
                                className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ) : null
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

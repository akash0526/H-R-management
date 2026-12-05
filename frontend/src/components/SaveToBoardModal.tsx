'use client';

import { useState } from 'react';
import { X, Plus, Check, Bookmark } from 'lucide-react';
import { buildApiUrl } from '@/lib/api';

export interface UserBoardSummary {
  id: string;
  title: string;
  is_public: boolean;
  saved_list_items: { place_id: string }[];
}

interface SaveToBoardModalProps {
  placeId: string;
  placeName: string;
  accessToken: string;
  boards: UserBoardSummary[];
  onClose: () => void;
  onBoardsUpdated: () => Promise<void>;
}

export default function SaveToBoardModal({
  placeId,
  placeName,
  accessToken,
  boards,
  onClose,
  onBoardsUpdated,
}: SaveToBoardModalProps) {
  const [newBoardTitle, setNewBoardTitle] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const togglePlaceInBoard = async (board: UserBoardSummary) => {
    setBusyId(board.id);
    setError('');
    const alreadyInBoard = board.saved_list_items?.some((i) => i.place_id === placeId);

    try {
      const res = alreadyInBoard
        ? await fetch(buildApiUrl(`/api/lists/${board.id}/items/${placeId}`), {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${accessToken}` },
          })
        : await fetch(buildApiUrl(`/api/lists/${board.id}/items`), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ place_id: placeId }),
          });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Could not update Trip Board.');
        return;
      }

      await onBoardsUpdated();
    } catch {
      setError('Network error while updating board.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBoardTitle.trim()) return;
    setCreating(true);
    setError('');

    try {
      const createRes = await fetch(buildApiUrl('/api/lists'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ title: newBoardTitle.trim(), is_public: false }),
      });
      const createData = await createRes.json().catch(() => ({}));
      if (!createRes.ok || !createData.list?.id) {
        setError(createData.error || 'Could not create Trip Board.');
        return;
      }

      const addRes = await fetch(buildApiUrl(`/api/lists/${createData.list.id}/items`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ place_id: placeId }),
      });

      setNewBoardTitle('');
      await onBoardsUpdated();
      if (!addRes.ok) {
        // The board exists but the place was not added; say so instead of reporting success.
        const addData = await addRes.json().catch(() => ({}));
        setError(
          `Trip Board "${createData.list.title}" was created, but ${placeName} could not be added. ${addData.error || 'Try adding it again from the list above.'}`
        );
      }
    } catch {
      setError('Network error while creating board.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-stone-200 w-full max-w-md p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-rose-600 flex items-center gap-1">
              <Bookmark className="w-3.5 h-3.5" />
              Save to Trip Board
            </p>
            <h3 className="text-base font-bold text-stone-900 mt-0.5">{placeName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-stone-100 text-stone-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {boards.length > 0 ? (
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {boards.map((board) => {
              const saved = board.saved_list_items?.some((i) => i.place_id === placeId);
              const isBusy = busyId === board.id;
              return (
                <button
                  key={board.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => togglePlaceInBoard(board)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left text-sm transition cursor-pointer ${
                    saved
                      ? 'bg-rose-50 border-rose-300 text-rose-900'
                      : 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100'
                  }`}
                >
                  <div>
                    <p className="font-semibold">{board.title}</p>
                    <p className="text-[11px] text-stone-500">
                      {board.saved_list_items?.length || 0} places •{' '}
                      {board.is_public ? 'Public' : 'Private'}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${
                      saved ? 'bg-rose-600 text-white' : 'bg-white border border-stone-300 text-stone-700'
                    }`}
                  >
                    {isBusy ? '...' : saved ? <><Check className="w-3 h-3" /> Saved</> : 'Add'}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-stone-500 bg-stone-50 p-3 rounded-xl">
            Create your first Trip Board below to save this place.
          </p>
        )}

        <form onSubmit={handleCreateAndSave} className="flex gap-2 pt-2 border-t border-stone-100">
          <input
            value={newBoardTitle}
            onChange={(e) => setNewBoardTitle(e.target.value)}
            maxLength={120}
            placeholder="New board (e.g. Pokhara Weekend)"
            className="flex-1 px-3 py-2 rounded-xl border border-stone-300 text-xs"
          />
          <button
            type="submit"
            disabled={creating || !newBoardTitle.trim()}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {creating ? '...' : 'Create & Save'}
          </button>
        </form>

        {error && <p className="text-xs text-red-600 bg-red-50 p-2 rounded-lg">{error}</p>}
      </div>
    </div>
  );
}

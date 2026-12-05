'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { useAuthUser } from '@/lib/useAuthUser';
import { buildApiUrl } from '@/lib/api';

export default function DeletePostButton({
  postId,
  authorId,
  placeOwnerId,
}: {
  postId: string;
  authorId?: string | null;
  placeOwnerId?: string | null;
}) {
  const router = useRouter();
  const { user, accessToken } = useAuthUser();
  const [deleting, setDeleting] = useState(false);

  if (!user || !accessToken) return null;
  if (user.id !== authorId && user.id !== placeOwnerId) return null;

  const handleDelete = async () => {
    if (!window.confirm('Delete this update? This cannot be undone.')) return;
    setDeleting(true);
    try {
      const res = await fetch(buildApiUrl(`/api/posts/${postId}`), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <button
      type="button"
      disabled={deleting}
      onClick={handleDelete}
      title="Delete post"
      className="inline-flex items-center gap-1 text-xs text-stone-400 hover:text-red-600 disabled:opacity-50 cursor-pointer"
    >
      <Trash2 className="w-3.5 h-3.5" />
      {deleting ? '...' : 'Delete'}
    </button>
  );
}

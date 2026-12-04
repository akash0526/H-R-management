'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Send, Calendar, ImagePlus, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { compressAndUploadImage } from '@/lib/uploadImage';
import { buildApiUrl } from '@/lib/api';

interface CreatePostFormProps {
  placeId: string;
}

export default function CreatePostForm({ placeId }: CreatePostFormProps) {
  const router = useRouter();
  const [postType, setPostType] = useState<'update' | 'special' | 'event' | 'vibe'>('update');
  const [caption, setCaption] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    setError('');
    try {
      const url = await compressAndUploadImage(file);
      setMediaUrl(url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caption.trim() || uploadingImage) return;

    setSubmitting(true);
    setError('');

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setError('Please sign in first to publish a post.');
        return;
      }

      const eventIso =
        postType === 'event' && eventDate ? new Date(eventDate).toISOString() : null;

      const res = await fetch(buildApiUrl('/api/posts'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          place_id: placeId,
          post_type: postType,
          caption: caption.trim(),
          media_urls: mediaUrl.trim() ? [mediaUrl.trim()] : [],
          event_date: eventIso,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to publish post');
        return;
      }

      setCaption('');
      setMediaUrl('');
      setEventDate('');
      router.refresh();
    } catch {
      setError('Network error — could not reach the server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-stone-800">Publish an Owner Update</span>
        <div className="flex gap-1.5">
          {(['update', 'special', 'event', 'vibe'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setPostType(type)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize cursor-pointer ${
                postType === type
                  ? 'bg-rose-600 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      <textarea
        required
        maxLength={1000}
        rows={2}
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
        placeholder="Share today's special, live music tonight, or room availability..."
        className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-rose-500"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="flex items-center gap-2">
          <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer">
            <ImagePlus className="w-3.5 h-3.5" />
            {uploadingImage
              ? 'Compressing & uploading...'
              : mediaUrl
              ? 'Photo attached ✓'
              : 'Upload Photo'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploadingImage || submitting}
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
          {mediaUrl && !uploadingImage && (
            <button
              type="button"
              onClick={() => setMediaUrl('')}
              title="Remove attached photo"
              className="p-1.5 rounded-lg border border-stone-200 text-stone-500 hover:text-stone-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {postType === 'event' && (
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            <input
              type="datetime-local"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-xl border border-stone-300 text-xs"
            />
          </div>
        )}
      </div>

      {error && <p className="text-xs text-red-600 bg-red-50 p-2 rounded-lg">{error}</p>}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting || uploadingImage || !caption.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          {uploadingImage ? 'Uploading...' : submitting ? 'Posting...' : 'Publish'}
        </button>
      </div>
    </form>
  );
}

'use client';

import { useState } from 'react';
import { Flag } from 'lucide-react';
import { buildApiUrl } from '@/lib/api';

export default function ReportPlaceButton({ placeId }: { placeId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('Wrong location on map');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(buildApiUrl(`/api/places/${placeId}/report`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, details }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not send report. Please try again later.');
        return;
      }
      setSent(true);
      setOpen(false);
    } catch {
      setError('Network error — could not send report.');
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    return <p className="text-xs text-emerald-700 mt-3">Thanks! Report submitted for review.</p>;
  }

  return (
    <div className="mt-3">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-700 cursor-pointer"
        >
          <Flag className="w-3 h-3" />
          Report an issue or suggest an edit
        </button>
      ) : (
        <form onSubmit={handleReport} className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
          >
            <option>Wrong location on map</option>
            <option>Permanently closed</option>
            <option>Wrong phone / WhatsApp</option>
            <option>Duplicate or spam</option>
          </select>
          <input
            value={details}
            maxLength={1000}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Optional details..."
            className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="px-3 py-1 rounded-lg bg-stone-900 text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Sending...' : 'Submit'}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setError('');
              }}
              className="px-3 py-1 rounded-lg text-stone-500 text-xs cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

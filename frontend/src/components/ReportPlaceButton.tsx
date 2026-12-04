'use client';

import { useState } from 'react';
import { Flag } from 'lucide-react';

export default function ReportPlaceButton({ placeId }: { placeId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('Wrong location on map');
  const [details, setDetails] = useState('');
  const [sent, setSent] = useState(false);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${apiUrl}/api/places/${placeId}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason, details }),
    });
    if (res.ok) {
      setSent(true);
      setOpen(false);
    }
  };

  if (sent) {
    return <p className="text-xs text-stone-500 mt-3">Thanks! Report submitted for review.</p>;
  }

  return (
    <div className="mt-3">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1 text-xs text-stone-400 hover:text-stone-600 cursor-pointer"
        >
          <Flag className="w-3 h-3" />
          Report or suggest an edit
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
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Optional details..."
            className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="px-3 py-1 rounded-lg bg-stone-900 text-white text-xs font-medium cursor-pointer"
            >
              Submit
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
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

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { buildApiUrl } from '@/lib/api';

export default function ClaimPlaceButton({ placeId }: { placeId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'owner' | 'manager'>('owner');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setStatus(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      if (!token) {
        router.push('/login');
        return;
      }

      const res = await fetch(buildApiUrl(`/api/places/${placeId}/claim`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ phone, role, notes }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus({ type: 'error', message: data.error || 'Could not submit claim.' });
        return;
      }

      setStatus({
        type: 'success',
        message: data.message || 'Claim submitted! Our team will verify via WhatsApp/phone.',
      });
      setOpen(false);
    } catch {
      setStatus({ type: 'error', message: 'Network error — could not submit claim.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-amber-900">Own or manage this business?</p>
          <p className="text-[11px] text-amber-700">
            Submit a claim request. We verify via WhatsApp/phone before granting owner access.
          </p>
        </div>
        {!open && status?.type !== 'success' && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Claim Business
          </button>
        )}
      </div>

      {open && (
        <form onSubmit={handleClaim} className="space-y-2 pt-2 border-t border-amber-200">
          <div className="flex flex-wrap gap-2">
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Your WhatsApp / Phone (+977...)"
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'owner' | 'manager')}
              className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
            >
              <option value="owner">Owner</option>
              <option value="manager">Manager</option>
            </select>
          </div>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            placeholder="Optional verification note (e.g. best time to call, website email)"
            className="w-full px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Submitting...' : 'Submit Claim'}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-3 py-1.5 rounded-lg text-amber-800 text-xs cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {status && (
        <p
          className={`text-[11px] font-medium ${
            status.type === 'success' ? 'text-emerald-700' : 'text-red-600'
          }`}
        >
          {status.message}
        </p>
      )}
    </div>
  );
}

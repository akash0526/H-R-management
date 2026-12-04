'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function ClaimPlaceButton({ placeId }: { placeId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('owner');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      if (!token) {
        router.push('/login');
        return;
      }

      const res = await fetch(`${apiUrl}/api/places/${placeId}/claim`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ phone, role }),
      });

      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error || 'Could not submit claim.');
        return;
      }

      setMessage(data.message || 'Claim submitted! We will verify via WhatsApp/phone.');
      setOpen(false);
    } catch {
      setMessage('Network error — is the backend running?');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-amber-900">Own this business?</p>
          <p className="text-[11px] text-amber-700">
            Submit a claim request. We verify via WhatsApp/phone before granting access.
          </p>
        </div>
        {!open && (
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
        <form onSubmit={handleClaim} className="flex flex-wrap gap-2 pt-2 border-t border-amber-200">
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
            onChange={(e) => setRole(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
          >
            <option value="owner">Owner</option>
            <option value="manager">Manager</option>
          </select>
          <button
            type="submit"
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Submitting...' : 'Submit'}
          </button>
        </form>
      )}

      {message && <p className="text-[11px] font-medium text-emerald-700">{message}</p>}
    </div>
  );
}
